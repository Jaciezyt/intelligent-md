import type { ComponentContract, ComponentNode, Diagnostic, DocNode, RangeInSource } from '@intelligent-md/core'
import { attributes } from './attributes.ts'
import type { ParseLimits } from './limits.ts'
import type { Marker } from './scan.ts'

export type ParseState = {
  source: string
  format: 'mdx' | 'mdc'
  final: boolean
  truncated: boolean
  recoverDisplayProps: boolean
  budget: Required<ParseLimits>
  contracts: ReadonlyMap<string, ComponentContract>
  markers: Marker[]
  locations: Map<DocNode, RangeInSource>
  attributesByNode: Map<ComponentNode, Map<string, RangeInSource>>
  diagnostics: Diagnostic[]
  pending: RangeInSource[]
  ids: Map<string, ComponentContract>
  actionHolders: ComponentNode[]
}

export function report(state: ParseState, code: string, message: string, { start, end }: RangeInSource, recovery: Diagnostic['recovery'] = 'text') {
  state.diagnostics.push({ code, message, range: { start, end }, recovery, severity: 'error', stage: 'parse' })
}

export function checkComponentBoundaries(state: ParseState, m: Marker, depth: number): boolean {
  if (m.unsupported) {
    report(state, 'UNSUPPORTED_SYNTAX', '暂不支持此组件语法', m.unsupported)
    return false
  }
  if (m.raw.length > state.budget.maxAttributeLength) {
    report(state, 'ATTRIBUTE_LIMIT', '组件属性超出长度限制', { start: m.base, end: m.base + m.raw.length })
    return false
  }
  if (depth >= state.budget.maxDepth || (state.format === 'mdc' && m.level !== depth + 2)) {
    report(state, 'INVALID_NESTING', '组件层级无效', m)
    return false
  }
  return true
}

function checkComponentProps(
  state: ParseState,
  m: Marker,
  contract: ComponentContract,
  node: ComponentNode,
  fields: Map<string, RangeInSource>
): boolean {
  let valid = true
  for (const [key, shape] of Object.entries(contract.props)) {
    if (shape.required && !fields.has(`props.${key}`)) {
      report(state, 'INVALID_PROP', `缺少必需属性 ${key}`, m)
      valid = false
    }
  }
  if (node.id && state.ids.has(node.id)) {
    report(state, 'DUPLICATE_ID', '实例 ID 重复', fields.get('id')!)
    valid = false
  }
  return valid
}

function hasForbiddenBody(state: ParseState, m: Marker, contract: ComponentContract, closeStart: number): boolean {
  if (contract.content !== 'none' || m.pair === undefined) return false
  if (!state.source.slice(m.end, closeStart).trim()) return false
  report(state, 'INVALID_CONTENT', '该组件不接受子内容', m)
  return true
}

function canAcceptPreview(state: ParseState, node: ComponentNode, before: number, opts: { extend: boolean; preview: boolean }): boolean {
  if (opts.extend && !state.final && state.diagnostics.slice(before).some(d => d.severity === 'error')) return false
  const interactive = Boolean(node.bind || node.action || node.args)
  return !((opts.preview || opts.extend) && interactive)
}

export function validateComponentNode(
  state: ParseState,
  m: Marker,
  contract: ComponentContract,
  opts: { closeStart: number; extend: boolean; preview: boolean }
) {
  const node: ComponentNode = { type: 'component', name: contract.name, props: {}, children: [] }
  const fields = new Map<string, RangeInSource>()
  const before = state.diagnostics.length
  const attrsOk = attributes({
    raw: m.raw,
    base: m.base,
    format: state.format,
    contract,
    node,
    fields,
    diagnostics: state.diagnostics,
    recoverDisplayProps: state.recoverDisplayProps && Boolean(contract.layout || contract.preview)
  })
  const propsOk = checkComponentProps(state, m, contract, node, fields)
  const bodyForbidden = hasForbiddenBody(state, m, contract, opts.closeStart)
  if (!attrsOk || !propsOk || bodyForbidden || !canAcceptPreview(state, node, before, opts)) {
    if (opts.extend && state.final) report(state, 'UNCLOSED_COMPONENT', '组件缺少完整的结束标记', m)
    return undefined
  }
  return { node, fields }
}
