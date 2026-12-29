import type { ComponentContract, DocNode } from '@intelligent-md/core'
import { markdown } from './markdown.ts'
import {
  isPartialPreview,
  previewItems,
  previewPartial,
  recordPlaceholder,
  recordWithheldPlaceholder
} from './preview.ts'
import type { Marker } from './scan.ts'
import { checkComponentBoundaries, report, validateComponentNode, type ParseState } from './validate.ts'

export type BlockSlice = {
  start: number
  end: number
  first: number
  until: number
  depth: number
  parentLevel?: number
  preview: boolean
  path: string
}

type BlockCursor = {
  nodes: DocNode[]
  cursor: number
  flush(to: number): void
  fallback(to: number, value?: string): void
}

function defer(state: ParseState, start: number, end: number): boolean {
  if (end - start > state.budget.maxPendingLength) {
    report(state, 'PENDING_LIMIT', 'Pending fragment exceeds limit; showing raw text', { start, end })
    return false
  }
  state.pending.push({ start, end })
  return true
}

function recoverUnclosed(state: ParseState, m: Marker, index: number, slice: BlockSlice) {
  report(state, 'UNCLOSED_COMPONENT', 'Component is missing a matching closing tag', m)
  // Skip complete nested containers as units, including their headings.
  let j = index + 1
  let boundary = slice.end
  while (j < slice.until) {
    const candidate = state.markers[j]
    if (candidate.kind === 'heading') {
      boundary = candidate.start
      break
    }
    const sameCloser = state.format === 'mdx' ? candidate.name === m.name : candidate.level === m.level
    if (candidate.kind === 'close' && sameCloser) {
      boundary = candidate.end
      j++
      break
    }
    j = (candidate.pair ?? j) + 1
  }
  return { boundary, nextIndex: j - 1 }
}

function extractUnknownText(state: ParseState, m: Marker, range: { childStart: number; endIndex: number; closeStart: number }) {
  let position = m.end
  let value = ''
  for (let j = range.childStart; j < range.endIndex; j++) {
    const marker = state.markers[j]
    if (marker.kind === 'heading' || marker.kind === 'fence') continue
    value += state.source.slice(position, marker.start)
    position = marker.end
  }
  if (m.pair !== undefined) value += state.source.slice(position, range.closeStart)
  return value.trim()
}

function resolvePlaceholder(contract: ComponentContract | undefined, final: boolean): string {
  if (!contract) return 'Component unavailable'
  return final ? 'Component not enabled' : ''
}

function shouldHidePending(state: ParseState, m: Marker, contract: ComponentContract | undefined, slice: BlockSlice): boolean {
  const tail = state.source.slice(m.end, slice.end)
  const waitingForClose = state.format === 'mdc' && Boolean(contract) && contract!.content === 'none'
    && /^:*$/.test(tail.trim())
  const pendingInline = m.kind === 'open' && Boolean(contract) && contract!.content === 'inline'
    && !/\r?\n[ \t]*\r?\n/.test(tail)
  const partial = m.kind === 'broken' || (state.format === 'mdc' && m.end === slice.end) || waitingForClose || pendingInline
  return !state.truncated && (slice.preview || partial)
}

function handleMathMarker(state: ParseState, m: Marker, slice: BlockSlice, out: BlockCursor) {
  if (m.kind === 'math') {
    const node: DocNode = { type: 'math', value: m.raw }
    state.locations.set(node, { start: m.start, end: m.end })
    out.nodes.push(node)
    out.cursor = m.end
    return
  }
  const canDefer = !state.final && m.end === slice.end && defer(state, m.start, m.end)
    && !state.truncated && !/\r?\n[ \t]*\r?\n\S/.test(state.source.slice(m.start, m.end))
  if (canDefer) {
    out.cursor = m.end
    return
  }
  if (state.final || m.end !== slice.end) report(state, 'UNCLOSED_MATH', 'Display math block is missing a closing delimiter', m)
  out.fallback(m.end)
}

function handleBrokenOrUnclosed(
  state: ParseState,
  m: Marker,
  index: number,
  slice: BlockSlice,
  out: BlockCursor
): { nextIndex: number; stop?: boolean } {
  const contract = state.contracts.get(m.name)
  if (!state.final) {
    if (defer(state, m.start, slice.end) && shouldHidePending(state, m, contract, slice)) {
      if (contract) {
        const previewed = isPartialPreview(contract.preview)
          ? previewPartial(state, m, contract, slice, out)
          : previewItems(state, m, contract, slice, out)
        if (!previewed) recordPlaceholder(state, m, contract, slice, out)
      }
      out.cursor = slice.end
    } else out.fallback(slice.end)
    return { nextIndex: index, stop: true }
  }
  const recovered = recoverUnclosed(state, m, index, slice)
  out.fallback(recovered.boundary)
  return { nextIndex: recovered.nextIndex }
}

function canExtendContainer(state: ParseState, m: Marker, contract: ComponentContract | undefined, end: number): boolean {
  if (m.kind !== 'open' || m.pair !== undefined || m.unsupported || !contract) return false
  const extendable = contract.content === 'blocks'
    ? Boolean(contract.layout || contract.preview)
    : contract.content === 'inline' && Boolean(contract.preview)
  if (!extendable) return false
  return state.format === 'mdx' || m.end < end || state.final
}

function mountComponentNode(
  state: ParseState,
  m: Marker,
  contract: ComponentContract,
  opts: { childStart: number; close: { start: number; end: number }; extend: boolean; slice: BlockSlice },
  out: BlockCursor
) {
  const { childStart, close, extend, slice } = opts
  const validated = validateComponentNode(state, m, contract, { closeStart: close.start, extend, preview: slice.preview })
  if (!validated) {
    out.fallback(close.end)
    return
  }
  const { node, fields } = validated
  if (extend && state.final) report(state, 'UNCLOSED_COMPONENT', 'Preview container is missing a closing tag; keeping visible content', m, 'keep')
  if (node.id) state.ids.set(node.id, contract)
  if (node.action || node.args) state.actionHolders.push(node)
  if (extend || m.pair !== undefined) {
    node.children = parseBlocks(state, {
      start: m.end,
      end: close.start,
      first: childStart,
      until: m.pair ?? slice.until,
      depth: slice.depth + 1,
      parentLevel: state.format === 'mdc' ? m.level : undefined,
      preview: slice.preview || extend,
      path: `${slice.path}.children[${out.nodes.length}]`
    })
  }
  out.nodes.push(node)
  state.attributesByNode.set(node, fields)
  state.locations.set(node, { start: out.cursor, end: close.end })
  out.cursor = close.end
}

function fallbackUnknownComponent(
  state: ParseState,
  m: Marker,
  contract: ComponentContract | undefined,
  opts: { childStart: number; endIndex: number; close: { start: number; end: number }; slice: BlockSlice },
  out: BlockCursor
) {
  if (!contract) report(state, 'UNKNOWN_COMPONENT', `Unregistered component ${m.name}`, m)
  const content = extractUnknownText(state, m, { childStart: opts.childStart, endIndex: opts.endIndex, closeStart: opts.close.start })
  if (contract && !state.final && opts.slice.preview && !content) {
    recordWithheldPlaceholder(state, m, contract, { closeEnd: opts.close.end, slice: opts.slice, out })
  }
  out.fallback(opts.close.end, content || resolvePlaceholder(contract, state.final))
}

function resolveComponentSpan(state: ParseState, m: Marker, index: number, extend: boolean, slice: BlockSlice) {
  const endMarker = m.pair ?? index
  return {
    childStart: index + 1,
    close: extend ? { start: slice.end, end: slice.end } : state.markers[endMarker],
    nextIndex: extend ? slice.until : endMarker
  }
}

function hasExternalEffects(contract: ComponentContract): boolean {
  return Boolean(
    contract.services?.length
    || (contract.actions && Object.keys(contract.actions).length > 0)
    || contract.requires
  )
}

function handleValidComponent(
  state: ParseState,
  m: Marker,
  index: number,
  opts: { contract: ComponentContract | undefined; extend: boolean; slice: BlockSlice },
  out: BlockCursor
): { nextIndex: number; stop?: boolean } {
  const { contract, extend, slice } = opts
  const { childStart, close, nextIndex } = resolveComponentSpan(state, m, index, extend, slice)
  if (!checkComponentBoundaries(state, m, slice.depth, slice.parentLevel)) {
    out.fallback(close.end)
    return { nextIndex }
  }
  // Inside an unclosed preview/layout container, keep withholding components that
  // declare external services or actions so side effects wait for confirmed bounds.
  const allowed = contract !== undefined && (!slice.preview || !hasExternalEffects(contract))
  if (!allowed || !contract) {
    fallbackUnknownComponent(state, m, contract, { childStart, endIndex: nextIndex, close, slice }, out)
    return { nextIndex }
  }
  if (extend && !state.final && !defer(state, m.start, m.end)) {
    out.fallback(slice.end)
    return { nextIndex, stop: true }
  }
  mountComponentNode(state, m, contract, { childStart, close, extend, slice }, out)
  return { nextIndex }
}

function handleComponentMarker(
  state: ParseState,
  m: Marker,
  index: number,
  slice: BlockSlice,
  out: BlockCursor
): { nextIndex: number; stop?: boolean } {
  const contract = state.contracts.get(m.name)
  const extend = canExtendContainer(state, m, contract, slice.end)
  if (m.kind === 'broken' || (m.kind === 'open' && m.pair === undefined && !extend)) {
    return handleBrokenOrUnclosed(state, m, index, slice, out)
  }
  if (m.kind === 'unsupported' || m.kind === 'close') {
    report(state, m.kind === 'close' ? 'UNEXPECTED_CLOSE' : 'UNSUPPORTED_SYNTAX', 'Unsupported syntax or unexpected closing tag', m)
    out.fallback(m.end)
    return { nextIndex: index }
  }
  return handleValidComponent(state, m, index, { contract, extend, slice }, out)
}

export function parseBlocks(state: ParseState, slice: BlockSlice): DocNode[] {
  const out: BlockCursor = {
    nodes: [],
    cursor: slice.start,
    flush(to) {
      if (to > out.cursor) out.nodes.push(...markdown(state, out.cursor, to))
      out.cursor = to
    },
    fallback(to, value = state.source.slice(out.cursor, to)) {
      const text: DocNode = { type: 'text', value }
      state.locations.set(text, { start: out.cursor, end: to })
      out.nodes.push(text)
      out.cursor = to
    }
  }

  for (let i = slice.first; i < slice.until; i++) {
    const m = state.markers[i]
    if (m.kind === 'heading') continue
    if (m.kind === 'fence') {
      if (!state.final && !defer(state, m.start, slice.end)) {
        out.flush(m.start)
        out.fallback(slice.end)
        break
      }
      continue
    }
    out.flush(m.start)
    if (m.kind === 'math' || m.kind === 'unfinishedMath') {
      handleMathMarker(state, m, slice, out)
      continue
    }
    const step = handleComponentMarker(state, m, i, slice, out)
    i = step.nextIndex
    if (step.stop) break
  }
  out.flush(slice.end)
  return out.nodes
}
