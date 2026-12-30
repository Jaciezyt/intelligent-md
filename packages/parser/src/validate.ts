import type { ComponentContract, ComponentNode, Diagnostic, DocNode, PendingPlaceholder, RangeInSource, ResolvedDialects } from '@intelligent-md/core'
import { attributes } from './attributes.ts'
import type { ParseLimits } from './limits.ts'
import type { ImagePolicy } from './markdown.ts'
import type { Marker } from './scan.ts'

export type ParseState = {
  source: string
  format: 'mdx' | 'mdc'
  final: boolean
  truncated: boolean
  recoverDisplayProps: boolean
  images?: ImagePolicy
  dialects: ResolvedDialects
  budget: Required<ParseLimits>
  contracts: ReadonlyMap<string, ComponentContract>
  markers: Marker[]
  locations: Map<DocNode, RangeInSource>
  attributesByNode: Map<ComponentNode, Map<string, RangeInSource>>
  diagnostics: Diagnostic[]
  pending: RangeInSource[]
  placeholders: PendingPlaceholder[]
  ids: Map<string, ComponentContract>
  actionHolders: ComponentNode[]
}

export function report(state: ParseState, code: string, message: string, { start, end }: RangeInSource, recovery: Diagnostic['recovery'] = 'text') {
  state.diagnostics.push({ code, message, range: { start, end }, recovery, severity: 'error', stage: 'parse' })
}

export function checkComponentBoundaries(state: ParseState, m: Marker, depth: number, parentLevel?: number): boolean {
  if (m.unsupported) {
    report(state, 'UNSUPPORTED_SYNTAX', 'Unsupported component syntax', m.unsupported)
    return false
  }
  if (m.raw.length > state.budget.maxAttributeLength) {
    report(state, 'ATTRIBUTE_LIMIT', 'Component attributes exceed length limit', { start: m.base, end: m.base + m.raw.length })
    return false
  }
  // Support both standard @nuxtjs/mdc (outer more colons) and streaming inner-more colons,
  // rejecting only same-level nesting collisions and excessive depth.
  if (depth >= state.budget.maxDepth || (state.format === 'mdc' && parentLevel !== undefined && m.level === parentLevel)) {
    report(state, 'INVALID_NESTING', 'Invalid component nesting', m)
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
      report(state, 'INVALID_PROP', `Missing required property ${key}`, m)
      valid = false
    }
  }
  if (node.id && state.ids.has(node.id)) {
    report(state, 'DUPLICATE_ID', 'Duplicate instance ID', fields.get('id')!)
    valid = false
  }
  return valid
}

function hasForbiddenBody(state: ParseState, m: Marker, contract: ComponentContract, closeStart: number): boolean {
  if (contract.content !== 'none' || m.pair === undefined) return false
  if (!state.source.slice(m.end, closeStart).trim()) return false
  report(state, 'INVALID_CONTENT', 'This component does not accept child content', m)
  return true
}

function canAcceptPreview(
  state: ParseState,
  node: ComponentNode,
  before: number,
  opts: { extend: boolean; preview: boolean; previewItems?: string }
): boolean {
  if (opts.extend && !state.final && state.diagnostics.slice(before).some(d => d.severity === 'error')) return false
  if (opts.previewItems) return !node.bind && !node.action && !node.args
  if (opts.extend) return !node.action && !node.args
  return true
}

function isDisplayOnly(contract: ComponentContract): boolean {
  return !contract.model && !contract.events && !contract.actions && !contract.services && !contract.requires
}

export function validateComponentNode(
  state: ParseState,
  m: Marker,
  contract: ComponentContract,
  opts: { closeStart: number; extend: boolean; preview: boolean; previewItems?: string }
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
    previewItems: opts.previewItems,
    recoverDisplayProps: state.recoverDisplayProps && isDisplayOnly(contract) && Boolean(contract.layout || contract.preview)
  })
  const propsOk = checkComponentProps(state, m, contract, node, fields)
  const bodyForbidden = hasForbiddenBody(state, m, contract, opts.closeStart)
  if (!attrsOk || !propsOk || bodyForbidden || !canAcceptPreview(state, node, before, opts)) {
    if (opts.extend && state.final) report(state, 'UNCLOSED_COMPONENT', 'Component is missing a matching closing tag', m)
    return undefined
  }
  return { node, fields }
}
