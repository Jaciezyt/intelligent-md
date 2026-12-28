import { fromMarkdown } from 'mdast-util-from-markdown'
import { mathOptions } from './inline-math.ts'
import type { Link, Nodes } from 'mdast'
import type { Diagnostic, DocNode, RangeInSource } from '@intelligent-md/core'

export type Locations = Map<DocNode, RangeInSource>

export type MarkdownContext = {
  source: string
  locations: Locations
  diagnostics: Diagnostic[]
  format: 'mdx' | 'mdc'
  final?: boolean
  truncated?: boolean
  pending?: RangeInSource[]
  budget?: { maxPendingLength: number }
}

const expressionPattern = {
  mdx: /(?<!\\)\{[^{}\r\n]*\}/g,
  mdc: /(?<!\\)\{\{[^{}\r\n]*\}\}|(?<![\\:\w]):[a-zA-Z][\w-]*(?:\[[^\]\r\n]*\]|\{[^{}\r\n]*\})/g
} as const

function reportExpressions(ctx: MarkdownContext, range: RangeInSource) {
  const raw = ctx.source.slice(range.start, range.end)
  for (const hit of raw.matchAll(expressionPattern[ctx.format])) {
    const at = range.start + hit.index
    ctx.diagnostics.push({
      code: 'UNSUPPORTED_SYNTAX',
      stage: 'parse',
      recovery: 'text',
      severity: 'warning',
      range: { start: at, end: at + hit[0].length },
      message: 'Dynamic expressions in body text are rendered as plain text'
    })
  }
}

function convertLink(ctx: MarkdownContext, node: Link, range: RangeInSource, convert: (n: Nodes) => DocNode): DocNode {
  // eslint-disable-next-line no-control-regex -- Strip ASCII control chars before URL scheme check.
  const url = node.url.replace(/[\u0000-\u0020]/g, '')
  if (!/^[\\/]{2}/.test(url) && (!/^[^/?#]*:/.test(url) || /^https?:\/\//i.test(url))) {
    return { type: 'link', url: node.url, children: node.children.map(convert) }
  }
  ctx.diagnostics.push({
    code: 'UNSAFE_LINK',
    range,
    stage: 'parse',
    severity: 'warning',
    recovery: 'text',
    message: 'Unsupported link protocol'
  })
  return { type: 'text', value: ctx.source.slice(range.start, range.end) }
}

const CONTAINERS = new Set(['paragraph', 'listItem', 'blockquote', 'strong', 'emphasis'])

function convertNode(ctx: MarkdownContext, n: Nodes, range: RangeInSource, convert: (child: Nodes) => DocNode): DocNode {
  if (CONTAINERS.has(n.type) && 'children' in n) {
    return { type: n.type as 'paragraph' | 'listItem' | 'blockquote' | 'strong' | 'emphasis', children: n.children.map(convert) }
  }
  switch (n.type) {
    case 'text':
      reportExpressions(ctx, range)
      return { type: 'text', value: n.value }
    case 'inlineMath': case 'inlineCode':
      return { type: n.type, value: n.value }
    case 'code':
      return { type: 'code', value: n.value, ...(n.lang ? { lang: n.lang } : {}) }
    case 'break': case 'thematicBreak':
      return { type: n.type }
    case 'list':
      return { type: 'list', ordered: Boolean(n.ordered), ...(typeof n.start === 'number' ? { start: n.start } : {}), children: n.children.map(convert) }
    case 'heading':
      return { type: n.type, depth: n.depth, children: n.children.map(convert) }
    case 'link':
      return convertLink(ctx, n, range, convert)
    default:
      return { type: 'text', value: ctx.source.slice(range.start, range.end) }
  }
}

function isEscaped(source: string, index: number): boolean {
  let slashes = 0
  while (index - 1 - slashes >= 0 && source[index - 1 - slashes] === '\\') slashes++
  return slashes % 2 === 1
}

function hasUnescapedBacktick(source: string, from: number, to: number): boolean {
  for (let i = from; i < to; i++) {
    if (source[i] === '`' && !isEscaped(source, i)) return true
  }
  return false
}

function lastUnclosedDollar(source: string, from: number, to: number, end: number): number {
  for (let i = to - 1; i >= from; i--) {
    if (source[i] !== '$') continue
    if (i > 0 && source[i - 1] === '$') continue
    if (isEscaped(source, i)) continue
    const next = i + 1 < end ? source[i + 1] : ''
    if (next === ' ' || next === '\t' || next === '\r' || next === '\n' || next === '$') continue
    return i
  }
  return -1
}

function trailingTextBlock(nodes: DocNode[]): Extract<DocNode, { type: 'paragraph' | 'heading' }> | undefined {
  let node = nodes.at(-1)
  while (node) {
    if (node.type === 'paragraph' || node.type === 'heading') return node
    if (node.type === 'list' || node.type === 'listItem' || node.type === 'blockquote') {
      node = node.children.at(-1)
      continue
    }
    return undefined
  }
  return undefined
}

function findTrailingInlineMath(ctx: MarkdownContext, nodes: DocNode[], end: number): number {
  const block = trailingTextBlock(nodes)
  if (!block) return -1
  const blockRange = ctx.locations.get(block)
  if (!blockRange || !/^[ \t]*$/.test(ctx.source.slice(blockRange.end, end))) return -1
  const lineStart = Math.max(
    blockRange.start,
    ctx.source.lastIndexOf('\n', end - 1) + 1,
    ctx.source.lastIndexOf('\r', end - 1) + 1
  )
  let limit = lineStart
  let candidate = -1
  for (let i = block.children.length - 1; i >= 0; i--) {
    const child = block.children[i]
    const range = ctx.locations.get(child)
    if (!range || range.end <= lineStart) break
    if (child.type === 'inlineMath' || child.type === 'inlineCode' || child.type === 'link' || child.type === 'break') {
      limit = Math.max(limit, range.end)
      break
    }
    if (child.type === 'text' && candidate === -1) {
      candidate = lastUnclosedDollar(ctx.source, Math.max(range.start, lineStart), range.end, end)
    }
  }
  return candidate === -1 || hasUnescapedBacktick(ctx.source, limit, candidate) ? -1 : candidate
}

function parseSlice(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  function convert(n: Nodes): DocNode {
    const range = { start: start + n.position!.start.offset!, end: start + n.position!.end.offset! }
    const node = convertNode(ctx, n, range, convert)
    ctx.locations.set(node, range)
    return node
  }
  return fromMarkdown(ctx.source.slice(start, end), mathOptions).children.map(convert)
}

export function markdown(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  const before = ctx.diagnostics.length
  const nodes = parseSlice(ctx, start, end)
  if (ctx.final !== false || ctx.truncated || end !== ctx.source.length) return nodes
  const trimAt = findTrailingInlineMath(ctx, nodes, end)
  if (trimAt === -1) return nodes
  const maxPending = ctx.budget?.maxPendingLength ?? Infinity
  if (end - trimAt > maxPending) return nodes
  ctx.pending?.push({ start: trimAt, end })
  ctx.diagnostics.length = before
  return trimAt > start ? parseSlice(ctx, start, trimAt) : []
}
