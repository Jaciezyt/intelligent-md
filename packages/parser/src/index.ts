import {
  createCatalog,
  matches,
  type ComponentContract,
  type ComponentNode,
  type Diagnostic,
  type DocNode,
  type DocumentTree,
  type RangeInSource
} from '@intelligent-md/core'
import { attributes } from './attributes.ts'
import { markdown } from './markdown.ts'
import { scan } from './scan.ts'
import { parseLimits, type ParseLimits } from './limits.ts'
export { parseLimits, type ParseLimits } from './limits.ts'

export type ParseInput = {
  limits?: ParseLimits
  /** Accept common model formatting mistakes on local presentation fields only. */
  recoverDisplayProps?: boolean
  source: string;
  format: 'mdx' | 'mdc';
  final: boolean;
  catalog: readonly ComponentContract[]
}
export type ParseResult = {
  tree: DocumentTree;
  ranges: Map<string, RangeInSource>;
  pending: RangeInSource[];
  diagnostics: Diagnostic[]
}

export function parse(input: ParseInput): ParseResult {
  const { source, format } = input
  const budget = parseLimits(input.limits)
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  if (source.length > budget.maxInputLength) {
    // Never finalize a partial token just because the input budget ended.
    let cut = budget.maxInputLength
    if (/[\uD800-\uDBFF]/.test(source[cut - 1])) cut--
    const result = parsePrefix({ ...input, source: source.slice(0, cut), final: false }, budget, true)
    const range = { start: cut, end: source.length }
    result.ranges.set('root', { start: 0, end: source.length })
    result.ranges.set(`root.children[${result.tree.children.length}]`, range)
    result.tree.children.push({ type: 'text', value: source.slice(cut) })
    result.pending = []
    result.diagnostics.push({ code: 'INPUT_LIMIT', stage: 'parse', severity: 'warning', recovery: 'text', message: '后续内容超出解析长度限制', range })
    return result
  }
  return parsePrefix(input, budget, false)
}

function parsePrefix({ source, format, final, catalog, recoverDisplayProps = false }: ParseInput, budget: Required<ParseLimits>, truncated: boolean): ParseResult {
  const contracts = createCatalog(catalog)
  const markers = scan(source, format, final, name => !!contracts.get(name)?.layout)
  const locations = new Map<DocNode, RangeInSource>()
  const attributesByNode = new Map<ComponentNode, Map<string, RangeInSource>>()
  const diagnostics: Diagnostic[] = []
  const pending: RangeInSource[] = []
  const ranges = new Map<string, RangeInSource>([['root', { start: 0, end: source.length }]])
  const ids = new Map<string, ComponentContract>()
  const buttons: ComponentNode[] = []

  function report(code: string, message: string, { start, end }: RangeInSource, recovery: Diagnostic['recovery'] = 'text') {
    diagnostics.push({ code, message, range: { start, end }, recovery, severity: 'error', stage: 'parse' })
  }

  function defer(start: number, end: number) {
    if (end - start > budget.maxPendingLength) {
      report('PENDING_LIMIT', '待定片段过长，暂以原文展示', { start, end })
      return false
    }
    pending.push({ start, end })
    return true
  }

  function blocks(start: number, end: number, first: number, until: number, depth: number, preview = false): DocNode[] {
    const nodes: DocNode[] = []
    let cursor = start
    function flush(to: number) {
      if (to > cursor) nodes.push(...markdown(source, cursor, to, locations, diagnostics, format))
      cursor = to
    }
    function fallback(to: number, value = source.slice(cursor, to)) {
      const text: DocNode = { type: 'text', value }
      locations.set(text, { start: cursor, end: to })
      nodes.push(text)
      cursor = to
    }
    for (let i = first; i < until; i++) {
      const m = markers[i]
      if (m.kind === 'heading') continue
      if (m.kind === 'fence') {
        if (!final && !defer(m.start, end)) {
          flush(m.start)
          fallback(end)
          break
        }
        continue
      }
      flush(m.start)
      if (m.kind === 'math') {
        const node: DocNode = { type: 'math', value: m.raw }
        locations.set(node, { start: m.start, end: m.end })
        nodes.push(node)
        cursor = m.end
        continue
      }
      if (m.kind === 'unfinishedMath') {
        if (!final && m.end === end) {
          // Hide an equation while it is being typed, but keep a later
          // paragraph readable as inert text if its delimiter never arrives.
          if (defer(m.start, m.end) && !truncated && !/\r?\n[ \t]*\r?\n\S/.test(source.slice(m.start, m.end))) {
            cursor = m.end
            continue
          }
        } else report('UNCLOSED_MATH', '块级公式缺少结束标记', m)
        fallback(m.end)
        continue
      }
      const contract = contracts.get(m.name)
      const local = !!(contract?.layout || contract?.preview)
      const unclosed = m.kind === 'open' && m.pair === undefined
      // A verified opening line can own a provisional subtree. Keep the real
      // start offset and ancestry so closing it never changes a child's key.
      const extend = unclosed && local && contract.content === 'blocks' && !m.unsupported
        && (format === 'mdx' || m.end < end || final)
      if (m.kind === 'broken' || (unclosed && !extend)) {
        if (!final) {
          const deferred = defer(m.start, end)
          // An unfinished opening line or JSON value is not readable content.
          // A hard input cutoff, unlike a live stream, cannot receive a suffix.
          const waitingForClose = format === 'mdc' && local && contract.content === 'none'
            && /^:*$/.test(source.slice(m.end, end).trim())
          const partial = m.kind === 'broken' || (format === 'mdc' && m.end === end) || waitingForClose
          if (deferred && !truncated && (preview || partial)) cursor = end
          else fallback(end)
          break
        }
        report('UNCLOSED_COMPONENT', '组件缺少完整的结束标记', m)
        // Skip complete nested containers as units, including their headings.
        let j = i + 1
        let boundary = end
        while (j < until) {
          const candidate = markers[j]
          if (candidate.kind === 'heading') {
            boundary = candidate.start
            break
          }
          // A mismatched closer does not establish a safe execution boundary.
          if (candidate.kind === 'close' && (format === 'mdx' ? candidate.name === m.name : candidate.level === m.level)) {
            boundary = candidate.end
            j++
            break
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
      const close = extend ? { start: end, end } : markers[m.pair ?? i]
      if (extend) {
        i = until
        // Only the opening tag remains pending, not all the text already shown.
        if (!final && !defer(m.start, m.end)) {
          fallback(end)
          break
        }
      } else if (m.pair !== undefined) i = m.pair
      if (m.unsupported) {
        report('UNSUPPORTED_SYNTAX', '暂不支持此组件语法', m.unsupported)
        fallback(close.end)
        continue
      }
      if (m.raw.length > budget.maxAttributeLength) {
        report('ATTRIBUTE_LIMIT', '组件属性超出长度限制', { start: m.base, end: m.base + m.raw.length })
        fallback(close.end)
        continue
      }
      if (depth >= budget.maxDepth || (format === 'mdc' && m.level !== depth + 2)) {
        report('INVALID_NESTING', '组件层级无效', m)
        fallback(close.end)
        continue
      }
      if (!contract || (preview && !local)) {
        if (!contract) report('UNKNOWN_COMPONENT', `未注册组件 ${m.name}`, m)
        // Extract readable content only. No recursive parsing or ID/action registration.
        let position = m.end
        let value = ''
        for (let j = childStart; j < i; j++) {
          const marker = markers[j]
          if (marker.kind === 'heading' || marker.kind === 'fence') continue
          value += source.slice(position, marker.start)
          position = marker.end
        }
        if (m.pair !== undefined) value += source.slice(position, close.start)
        const placeholder = !contract ? '组件不可用' : final ? '组件未启用' : ''
        fallback(close.end, value.trim() || placeholder)
        continue
      }
      const node: ComponentNode = { type: 'component', name: contract.name, props: {}, children: [] }
      const fields = new Map<string, RangeInSource>()
      const before = diagnostics.length
      let valid = attributes(m.raw, m.base, format, contract, node, fields, diagnostics, recoverDisplayProps && local)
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
      if (!valid || (extend && !final && diagnostics.slice(before).some(d => d.severity === 'error'))
        || ((preview || extend) && (node.bind || node.action || node.args))) {
        if (extend && final) report('UNCLOSED_COMPONENT', '组件缺少完整的结束标记', m)
        fallback(close.end)
        continue
      }
      if (extend && final) report('UNCLOSED_COMPONENT', '展示容器缺少结束标记，已保留可预览内容', m, 'keep')
      if (node.id) ids.set(node.id, contract)
      if (node.action || node.args) buttons.push(node)
      if (extend || m.pair !== undefined) {
        node.children = blocks(m.end, close.start, childStart, m.pair ?? until, depth + 1, preview || extend)
      }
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
