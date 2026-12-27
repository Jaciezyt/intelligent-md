import { fromMarkdown } from 'mdast-util-from-markdown'
import { mathOptions } from './inline-math.ts'
import type { Nodes } from 'mdast'
import type { Diagnostic, DocNode, RangeInSource } from '@intelligent-md/core'

export type Locations = Map<DocNode, RangeInSource>

export function markdown(source: string, start: number, end: number, locations: Locations, diagnostics: Diagnostic[], format: 'mdx' | 'mdc'): DocNode[] {
  function convert(n: Nodes): DocNode {
    const range = { start: start + n.position!.start.offset!, end: start + n.position!.end.offset! }
    function build(): DocNode {
      switch (n.type) {
        case 'text': {
          const raw = source.slice(range.start, range.end)
          const pattern = format === 'mdx' ? /(?<!\\)\{[^{}\r\n]*\}/g : /(?<!\\)\{\{[^{}\r\n]*\}\}|(?<![\\:\w]):[a-zA-Z][\w-]*(?:\[[^\]\r\n]*\]|\{[^{}\r\n]*\})/g
          for (const hit of raw.matchAll(pattern)) {
            const at = range.start + hit.index
            diagnostics.push({ code: 'UNSUPPORTED_SYNTAX', stage: 'parse', recovery: 'text', severity: 'warning', range: { start: at, end: at + hit[0].length }, message: '\u6B63\u6587\u4E2D\u7684\u52A8\u6001\u8868\u8FBE\u5F0F\u4EC5\u4F5C\u4E3A\u6587\u5B57\u5C55\u793A' })
          }
          return { type: 'text', value: n.value }
        }
        case 'inlineMath': case 'inlineCode': return { type: n.type, value: n.value }
        case 'code': return { type: 'code', value: n.value, ...(n.lang ? { lang: n.lang } : {}) }
        case 'break': case 'thematicBreak': return { type: n.type }
        case 'list': return { type: 'list', ordered: !!n.ordered, ...(typeof n.start === 'number' ? { start: n.start } : {}), children: n.children.map(convert) }
        case 'paragraph': case 'listItem': case 'blockquote': case 'strong': case 'emphasis':
          return { type: n.type, children: n.children.map(convert) }
        case 'heading': return { type: n.type, depth: n.depth, children: n.children.map(convert) }
        case 'link': {
          // eslint-disable-next-line no-control-regex -- Strip ASCII control chars before URL scheme check.
          const url = n.url.replace(/[\u0000-\u0020]/g, '')
          if (!/^[\\/]{2}/.test(url) && (!/^[^/?#]*:/.test(url) || /^https?:\/\//i.test(url))) {
            return { type: 'link', url: n.url, children: n.children.map(convert) }
          }
          diagnostics.push({ code: 'UNSAFE_LINK', range, stage: 'parse', severity: 'warning', recovery: 'text', message: '链接协议不受支持' })
          return { type: 'text', value: source.slice(range.start, range.end) }
        }
        default: return { type: 'text', value: source.slice(range.start, range.end) }
      }
    }
    const node = build()
    locations.set(node, range)
    return node
  }
  return fromMarkdown(source.slice(start, end), mathOptions).children.map(convert)
}
