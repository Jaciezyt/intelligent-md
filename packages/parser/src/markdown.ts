import { fromMarkdown, type Options } from 'mdast-util-from-markdown'
import { gfmAutolinkLiteralFromMarkdown } from 'mdast-util-gfm-autolink-literal'
import { gfmStrikethroughFromMarkdown } from 'mdast-util-gfm-strikethrough'
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table'
import { gfmTaskListItemFromMarkdown } from 'mdast-util-gfm-task-list-item'
import { gfmAutolinkLiteral } from 'micromark-extension-gfm-autolink-literal'
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough'
import { gfmTable } from 'micromark-extension-gfm-table'
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item'
import {
  buildImageNode,
  findTrailingUnclosedImg,
  isSafeLinkUrl,
  parseHtmlImage,
  parseMdcImageSuffix,
  type ImageInfo,
  type ImagePolicy,
  type ImageResolver
} from './image.ts'
import { mathOptions } from './inline-math.ts'
import type { Image, Link, Nodes, Table, TableCell, TableRow } from 'mdast'
import type { Diagnostic, DocNode, ImageNode, RangeInSource, ResolvedDialects, TableAlign, TableCellNode, TableRowNode } from '@intelligent-md/core'
import { applyAstDialects, parseSliceWithBlockDialects } from './dialects.ts'

export type { ImageInfo, ImagePolicy, ImageResolver }

const markdownOptions: Options = {
  extensions: [
    ...(mathOptions.extensions ?? []),
    gfmTable(),
    gfmStrikethrough(),
    gfmTaskListItem()
  ],
  mdastExtensions: [
    ...(mathOptions.mdastExtensions ?? []),
    gfmTableFromMarkdown(),
    gfmStrikethroughFromMarkdown(),
    gfmTaskListItemFromMarkdown()
  ]
}

const markdownOptionsWithAutolink: Options = {
  extensions: [
    ...(markdownOptions.extensions ?? []),
    gfmAutolinkLiteral()
  ],
  mdastExtensions: [
    ...(markdownOptions.mdastExtensions ?? []),
    gfmAutolinkLiteralFromMarkdown()
  ]
}

export type Locations = Map<DocNode, RangeInSource>

export type MarkdownContext = {
  source: string
  locations: Locations
  diagnostics: Diagnostic[]
  format: 'mdx' | 'mdc'
  images?: ImagePolicy
  dialects: ResolvedDialects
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
  if (isSafeLinkUrl(node.url)) {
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

function convertImage(ctx: MarkdownContext, node: Image, range: RangeInSource): DocNode {
  return buildImageNode(ctx, { url: node.url, alt: node.alt ?? '', ...(node.title ? { title: node.title } : {}) }, range)
}

function convertHtml(ctx: MarkdownContext, value: string, range: RangeInSource): DocNode {
  const parsed = parseHtmlImage(value)
  if (parsed) return buildImageNode(ctx, parsed, range)
  return { type: 'text', value: ctx.source.slice(range.start, range.end) }
}

function convertTable(node: Table, convert: (n: Nodes) => DocNode): DocNode {
  const align = node.align?.some(Boolean) ? (node.align as readonly TableAlign[]) : undefined
  return {
    type: 'table',
    ...(align ? { align } : {}),
    children: node.children.map(row => convert(row) as TableRowNode)
  }
}

const CONTAINERS = new Set(['paragraph', 'blockquote', 'strong', 'emphasis', 'delete'])

function convertComplex(ctx: MarkdownContext, n: Nodes, range: RangeInSource, convert: (child: Nodes) => DocNode): DocNode {
  switch (n.type) {
    case 'list':
      return { type: 'list', ordered: Boolean(n.ordered), ...(typeof n.start === 'number' ? { start: n.start } : {}), children: n.children.map(convert) }
    case 'listItem':
      return { type: 'listItem', ...(typeof n.checked === 'boolean' ? { checked: n.checked } : {}), children: n.children.map(convert) }
    case 'heading':
      return { type: n.type, depth: n.depth, children: n.children.map(convert) }
    case 'link':
      return convertLink(ctx, n, range, convert)
    case 'image':
      return convertImage(ctx, n, range)
    case 'html':
      return convertHtml(ctx, n.value, range)
    case 'table':
      return convertTable(n, convert)
    case 'tableRow':
      return { type: 'tableRow', children: (n as TableRow).children.map(cell => convert(cell) as TableCellNode) }
    case 'tableCell':
      return { type: 'tableCell', children: (n as TableCell).children.map(convert) }
    default:
      return { type: 'text', value: ctx.source.slice(range.start, range.end) }
  }
}

function convertNode(ctx: MarkdownContext, n: Nodes, range: RangeInSource, convert: (child: Nodes) => DocNode): DocNode {
  if (CONTAINERS.has(n.type) && 'children' in n) {
    return { type: n.type as 'paragraph' | 'blockquote' | 'strong' | 'emphasis' | 'delete', children: n.children.map(convert) }
  }
  switch (n.type) {
    case 'text':
      reportExpressions(ctx, range)
      return { type: 'text', value: n.value }
    case 'inlineMath': case 'inlineCode':
      return { type: n.type, value: n.value }
    case 'code':
      return {
        type: 'code',
        value: n.value,
        ...(n.lang ? { lang: n.lang } : {}),
        ...(ctx.dialects.codeMeta && n.meta ? { meta: n.meta } : {})
      }
    case 'break': case 'thematicBreak':
      return { type: n.type }
    default:
      return convertComplex(ctx, n, range, convert)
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

const MATH_STOPPERS = new Set(['inlineMath', 'inlineCode', 'link', 'image', 'break'])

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
    if (MATH_STOPPERS.has(child.type)) {
      limit = Math.max(limit, range.end)
      break
    }
    if (child.type === 'text' && candidate === -1) {
      candidate = lastUnclosedDollar(ctx.source, Math.max(range.start, lineStart), range.end, end)
    }
  }
  return candidate === -1 || hasUnescapedBacktick(ctx.source, limit, candidate) ? -1 : candidate
}

function mergeMdcImageSuffix(
  ctx: MarkdownContext,
  img: ImageNode,
  next: Extract<DocNode, { type: 'text' }>,
  out: DocNode[]
): boolean {
  const parsed = parseMdcImageSuffix(next.value)
  if (!parsed) return false
  const sized: ImageNode = {
    ...img,
    ...(parsed.width !== undefined ? { width: parsed.width } : {}),
    ...(parsed.height !== undefined ? { height: parsed.height } : {})
  }
  const imgRange = ctx.locations.get(img)
  const nextRange = ctx.locations.get(next)
  if (imgRange) ctx.locations.set(sized, { start: imgRange.start, end: imgRange.end + parsed.consumed })
  out.push(sized)
  const rest = next.value.slice(parsed.consumed)
  if (rest) {
    const restNode: DocNode = { type: 'text', value: rest }
    if (nextRange) ctx.locations.set(restNode, { start: nextRange.start + parsed.consumed, end: nextRange.end })
    out.push(restNode)
  }
  return true
}

function attachMdcImageDimensions(ctx: MarkdownContext, nodes: DocNode[]): DocNode[] {
  if (ctx.format !== 'mdc') return nodes
  const out: DocNode[] = []
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    if ('children' in node && node.type !== 'component') {
      node.children = attachMdcImageDimensions(ctx, node.children) as never
    }
    const next = nodes[i + 1]
    if (node.type === 'image' && next?.type === 'text' && mergeMdcImageSuffix(ctx, node, next, out)) {
      i++
      continue
    }
    out.push(node)
  }
  return out
}

function parseRawSlice(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  function convert(n: Nodes): DocNode {
    const range = { start: start + n.position!.start.offset!, end: start + n.position!.end.offset! }
    const node = convertNode(ctx, n, range, convert)
    ctx.locations.set(node, range)
    return node
  }
  const opts = ctx.dialects.autolinkLiterals ? markdownOptionsWithAutolink : markdownOptions
  return attachMdcImageDimensions(ctx, fromMarkdown(ctx.source.slice(start, end), opts).children.map(convert))
}

function parseDetachedSlice(ctx: MarkdownContext, text: string, fallbackRange: RangeInSource): DocNode[] {
  const localCtx: MarkdownContext = { ...ctx, source: text }
  function convert(n: Nodes): DocNode {
    const node = convertNode(localCtx, n, fallbackRange, convert)
    ctx.locations.set(node, fallbackRange)
    return node
  }
  const opts = ctx.dialects.autolinkLiterals ? markdownOptionsWithAutolink : markdownOptions
  return attachMdcImageDimensions(localCtx, fromMarkdown(text, opts).children.map(convert))
}

function parseSlice(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  const blocks = parseSliceWithBlockDialects(ctx.source, start, end, {
    parseRaw: (s, e) => parseRawSlice(ctx, s, e),
    parseDetached: (text, range) => parseDetachedSlice(ctx, text, range),
    locations: ctx.locations,
    format: ctx.format,
    dialects: ctx.dialects
  })
  return applyAstDialects(blocks, ctx.dialects, ctx.locations)
}

function trimStreamingTail(ctx: MarkdownContext, nodes: DocNode[], start: number, end: number, before: number): DocNode[] {
  const maxPending = ctx.budget?.maxPendingLength ?? Infinity
  const trimAt = findTrailingInlineMath(ctx, nodes, end)
  if (trimAt === -1 || end - trimAt > maxPending) return nodes
  ctx.pending?.push({ start: trimAt, end })
  ctx.diagnostics.length = before
  return trimAt > start ? parseSlice(ctx, start, trimAt) : []
}

export function markdown(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  const streamingTail = ctx.final === false && !ctx.truncated && end === ctx.source.length
  const maxPending = ctx.budget?.maxPendingLength ?? Infinity
  if (streamingTail) {
    const imgCut = findTrailingUnclosedImg(ctx.source, start, end)
    if (imgCut !== -1 && end - imgCut <= maxPending) {
      ctx.pending?.push({ start: imgCut, end })
      return imgCut > start ? parseSlice(ctx, start, imgCut) : []
    }
  }
  const before = ctx.diagnostics.length
  const nodes = parseSlice(ctx, start, end)
  return streamingTail ? trimStreamingTail(ctx, nodes, start, end, before) : nodes
}
