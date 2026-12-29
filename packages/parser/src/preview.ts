import { isObject, type ComponentContract, type ComponentNode, type DocNode, type Json } from '@intelligent-md/core'
import { parsePartialAttributes } from './partial.ts'
import type { Marker } from './scan.ts'
import { checkComponentBoundaries, validateComponentNode, type ParseState } from './validate.ts'

export type PreviewSlice = {
  end: number
  depth: number
  parentLevel?: number
  path: string
}

export type PreviewTarget = {
  nodes: DocNode[]
}

const emptySet: ReadonlySet<string> = new Set()

export function isPartialPreview(preview: ComponentContract['preview']): boolean {
  return preview === 'partial' || (typeof preview === 'object' && 'partial' in preview)
}

function isItemsPreview(preview: ComponentContract['preview']): preview is { items: string } {
  return typeof preview === 'object' && 'items' in preview
}

function atomicFields(preview: ComponentContract['preview']): ReadonlySet<string> {
  if (typeof preview === 'object' && 'partial' in preview && preview.atomic) return new Set(preview.atomic)
  return emptySet
}

function hasValueAtPath(value: unknown, segments: string[], index: number): boolean {
  if (value === undefined) return false
  if (index === segments.length) return true
  if (Array.isArray(value)) return value.some(item => hasValueAtPath(item, segments, index))
  if (isObject(value)) return Object.hasOwn(value, segments[index]) && hasValueAtPath(value[segments[index]], segments, index + 1)
  return false
}

function satisfiesRequired(props: Record<string, Json>, preview: ComponentContract['preview']): boolean {
  if (typeof preview !== 'object' || !('partial' in preview) || !preview.require?.length) return true
  return preview.require.every(fieldPath => hasValueAtPath(props, fieldPath.split('.'), 0))
}

function isTagNameConfirmed(state: ParseState, m: Marker, slice: PreviewSlice): boolean {
  if (!m.name) return false
  if (state.format === 'mdx') return m.base > m.start && (m.kind !== 'broken' || slice.end > m.base)
  return m.base > m.start || m.end < slice.end
}

function resolvePendingRaw(state: ParseState, m: Marker, contract: ComponentContract, slice: PreviewSlice): string | undefined {
  if (!isTagNameConfirmed(state, m, slice) || slice.end !== state.source.length) return undefined
  if (m.kind === 'open') {
    if (contract.content === 'inline' && !/\r?\n[ \t]*\r?\n/.test(state.source.slice(m.end))) return m.raw
    if (state.format !== 'mdc') return undefined
    const atLineEnd = m.end === slice.end
    const waitingClose = contract.content === 'none' && /^:*$/.test(state.source.slice(m.end).trim())
    if (!atLineEnd && !waitingClose) return undefined
    return m.raw
  }
  return m.base > m.start ? state.source.slice(m.base) : ''
}

function isDisplayOnly(contract: ComponentContract): boolean {
  return !contract.model && !contract.events && !contract.actions && !contract.services && !contract.requires
}

export function previewPartial(state: ParseState, m: Marker, contract: ComponentContract, slice: PreviewSlice, out: PreviewTarget): boolean {
  const raw = resolvePendingRaw(state, m, contract, slice)
  if (raw === undefined) return false
  const marker = { ...m, raw, end: slice.end }
  const draft: ParseState = { ...state, diagnostics: [] }
  if (!checkComponentBoundaries(draft, marker, slice.depth, slice.parentLevel)) return false
  const parsed = parsePartialAttributes({
    raw,
    base: m.base,
    format: state.format,
    contract,
    recoverDisplayProps: state.recoverDisplayProps && isDisplayOnly(contract),
    atomic: atomicFields(contract.preview),
    allowReserved: false
  })
  if (!parsed || !satisfiesRequired(parsed.props, contract.preview)) return false
  const node: ComponentNode = {
    type: 'component',
    name: contract.name,
    props: parsed.props,
    children: [],
    streaming: true,
    ...(parsed.bind ? { bind: parsed.bind } : {})
  }
  out.nodes.push(node)
  state.attributesByNode.set(node, parsed.fields)
  state.locations.set(node, { start: m.start, end: slice.end })
  return true
}

export function previewItems(state: ParseState, m: Marker, contract: ComponentContract, slice: PreviewSlice, out: PreviewTarget): boolean {
  if (!isItemsPreview(contract.preview) || m.base <= m.start || slice.end !== state.source.length) return false
  if (m.kind === 'open' && (state.format !== 'mdc' || !/^:*$/.test(state.source.slice(m.end).trim()))) return false
  const raw = m.kind === 'open' ? m.raw : state.source.slice(m.base)
  const marker = { ...m, raw, end: slice.end }
  // A pending tag must not publish missing-prop errors or register action targets.
  const draft: ParseState = { ...state, diagnostics: [] }
  if (!checkComponentBoundaries(draft, marker, slice.depth, slice.parentLevel)) return false
  const result = validateComponentNode(draft, marker, contract, {
    closeStart: slice.end,
    extend: false,
    preview: true,
    previewItems: contract.preview.items
  })
  if (!result || draft.diagnostics.some(d => d.severity === 'error')) return false
  result.node.streaming = true
  out.nodes.push(result.node)
  state.attributesByNode.set(result.node, result.fields)
  state.locations.set(result.node, { start: m.start, end: slice.end })
  return true
}

export function recordPlaceholder(state: ParseState, m: Marker, contract: ComponentContract, slice: PreviewSlice, out: PreviewTarget) {
  if (contract.layout) return
  const raw = resolvePendingRaw(state, m, contract, slice)
  if (raw === undefined) return
  const marker = { ...m, raw, end: slice.end }
  const draft: ParseState = { ...state, diagnostics: [] }
  if (!checkComponentBoundaries(draft, marker, slice.depth, slice.parentLevel)) return
  const parsed = parsePartialAttributes({
    raw,
    base: m.base,
    format: state.format,
    contract,
    recoverDisplayProps: state.recoverDisplayProps && isDisplayOnly(contract) && Boolean(contract.layout || contract.preview),
    atomic: emptySet,
    allowReserved: true
  })
  if (!parsed) return
  state.placeholders.push({
    name: contract.name,
    parent: slice.path,
    index: out.nodes.length,
    range: { start: m.start, end: slice.end },
    props: parsed.props
  })
}

export function recordWithheldPlaceholder(
  state: ParseState,
  m: Marker,
  contract: ComponentContract,
  opts: { closeEnd: number; slice: PreviewSlice; out: PreviewTarget }
) {
  const parsed = parsePartialAttributes({
    raw: m.raw,
    base: m.base,
    format: state.format,
    contract,
    recoverDisplayProps: false,
    atomic: emptySet,
    allowReserved: true
  })
  state.placeholders.push({
    name: contract.name,
    parent: opts.slice.path,
    index: opts.out.nodes.length,
    range: { start: m.start, end: opts.closeEnd },
    props: parsed?.props ?? {}
  })
}
