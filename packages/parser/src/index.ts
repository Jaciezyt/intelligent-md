import { createCatalog, matches } from '@intelligent-md/core'
import type { ComponentContract, ComponentNode, Diagnostic, DocNode, DocumentTree, RangeInSource } from '@intelligent-md/core'
import { attributes } from './attributes.ts'
import { markdown } from './markdown.ts'
import { scan } from './scan.ts'

export type ParseInput = {
  source: string; format: 'mdx' | 'mdc'; final: boolean; catalog: readonly ComponentContract[]
}
export type ParseResult = {
  tree: DocumentTree; ranges: Map<string, RangeInSource>; pending: RangeInSource[]; diagnostics: Diagnostic[]
}

export function parse({ source, format, final, catalog }: ParseInput): ParseResult {
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  const contracts = createCatalog(catalog)
  const markers = scan(source, format, final)
  const locations = new Map<DocNode, RangeInSource>()
  const attributesByNode = new Map<ComponentNode, Map<string, RangeInSource>>()
  const diagnostics: Diagnostic[] = [], pending: RangeInSource[] = []
  const ranges = new Map<string, RangeInSource>([['root', { start: 0, end: source.length }]])
  const ids = new Map<string, ComponentContract>()
  const buttons: ComponentNode[] = []

  function report(code: string, message: string, { start, end }: RangeInSource, recovery: Diagnostic['recovery'] = 'text') {
    diagnostics.push({ code, message, range: { start, end }, recovery, severity: 'error', stage: 'parse' })
  }

  function blocks(start: number, end: number, first: number, until: number, depth: number): DocNode[] {
    const nodes: DocNode[] = []
    let cursor = start
    function flush(to: number) {
      if (to > cursor) nodes.push(...markdown(source, cursor, to, locations, diagnostics, format))
      cursor = to
    }
    function fallback(to: number) {
      const text: DocNode = { type: 'text', value: source.slice(cursor, to) }
      locations.set(text, { start: cursor, end: to })
      nodes.push(text)
      cursor = to
    }
    for (let i = first; i < until; i++) {
      const m = markers[i]
      if (m.kind === 'heading') continue
      if (m.kind === 'fence') {
        if (!final) pending.push({ start: m.start, end })
        continue
      }
      flush(m.start)
      if (m.kind === 'broken' || (m.kind === 'open' && m.pair === undefined)) {
        if (!final) {
          pending.push({ start: m.start, end })
          fallback(end)
          break
        }
        report('UNCLOSED_COMPONENT', '组件缺少完整的结束标记', m)
        // Skip complete nested containers as units, including their headings.
        let j = i + 1
        let boundary = end
        while (j < until) {
          const candidate = markers[j]
          if (candidate.kind === 'heading') { boundary = candidate.start; break }
          // A mismatched closer does not establish a safe execution boundary.
          if (candidate.kind === 'close' && (format === 'mdx' ? candidate.name === m.name : candidate.level === m.level)) {
            boundary = candidate.end; j++; break
          }
          j = (candidate.pair ?? j) + 1
        }
        fallback(boundary)
        i = j - 1
        continue
      }
      if (m.kind === 'unsupported' || m.kind === 'close') {
        report(m.kind === 'close' ? 'UNEXPECTED_CLOSE' : 'UNSUPPORTED_SYNTAX', '不支持的语法或结束标记', m)
        fallback(m.end)
        continue
      }
      const childStart = i + 1
      const close = markers[m.pair ?? i]
      if (m.pair !== undefined) i = m.pair
      const contract = contracts.get(m.name)
      if (depth >= 100 || (format === 'mdc' && m.level !== depth + 2)) {
        report('INVALID_NESTING', '组件层级无效', m)
        fallback(close.end)
        continue
      }
      if (!contract) {
        report('UNKNOWN_COMPONENT', `未注册组件 ${m.name}`, m)
        fallback(close.end)
        continue
      }
      const node: ComponentNode = { type: 'component', name: contract.name, props: {}, children: [] }
      const fields = new Map<string, RangeInSource>()
      let valid = attributes(m.raw, m.base, format, contract, node, fields, diagnostics)
      for (const [key, shape] of Object.entries(contract.props)) {
        if (shape.required && !fields.has(`props.${key}`)) {
          report('INVALID_PROP', `缺少必需属性 ${key}`, m)
          valid = false
        }
      }
      if (node.id && ids.has(node.id)) {
        report('DUPLICATE_ID', '实例 ID 重复', fields.get('id')!)
        valid = false
      }
      if (contract.content === 'none' && m.pair !== undefined && source.slice(m.end, close.start).trim()) {
        report('INVALID_CONTENT', '该组件不接受子内容', m)
        valid = false
      }
      if (!valid) { fallback(close.end); continue }
      if (node.id) ids.set(node.id, contract)
      if (node.action || node.args) buttons.push(node)
      if (m.pair !== undefined) node.children = blocks(m.end, close.start, childStart, m.pair, depth + 1)
      nodes.push(node)
      attributesByNode.set(node, fields)
      locations.set(node, { start: cursor, end: close.end })
      cursor = close.end
    }
    flush(end)
    return nodes
  }
  const tree: DocumentTree = { type: 'root', children: blocks(0, source.length, 0, markers.length, 0) }
  // Resolve after collecting IDs so a button may precede its target. Availability
  // of views, services and live targets is deliberately not inferred here.
  for (const node of buttons) {
    const [target, action] = node.action?.split('.') ?? []
    const contract = ids.get(target)
    if (node.action && !contract) continue
    const actions = contract?.actions ?? {}
    if (!node.action || !Object.hasOwn(actions, action) || !matches(actions[action], node.args ?? {})) {
      const fields = attributesByNode.get(node)!
      report('INVALID_ACTION', '动作或参数与契约不符', fields.get('args') ?? fields.get('action')!, 'disable')
      delete node.action
      delete node.args
    }
  }
  function index(nodes: DocNode[], parent: string) {
    nodes.forEach((n, i) => {
      const path = `${parent}.children[${i}]`
      ranges.set(path, locations.get(n)!)
      if (n.type === 'component') {
        for (const [key, range] of attributesByNode.get(n)!) ranges.set(`${path}.${key}`, range)
      }
      if ('children' in n) index(n.children, path)
    })
  }
  index(tree.children, 'root')
  diagnostics.sort((a, b) => a.range!.start - b.range!.start)
  return { tree, ranges, pending, diagnostics }
}
