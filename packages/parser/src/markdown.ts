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
      message: '\u6B63\u6587\u4E2D\u7684\u52A8\u6001\u8868\u8FBE\u5F0F\u4EC5\u4F5C\u4E3A\u6587\u5B57\u5C55\u793A'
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
    message: '链接协议不受支持'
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

export function markdown(ctx: MarkdownContext, start: number, end: number): DocNode[] {
  function convert(n: Nodes): DocNode {
    const range = { start: start + n.position!.start.offset!, end: start + n.position!.end.offset! }
    const node = convertNode(ctx, n, range, convert)
    ctx.locations.set(node, range)
    return node
  }
  return fromMarkdown(ctx.source.slice(start, end), mathOptions).children.map(convert)
}
