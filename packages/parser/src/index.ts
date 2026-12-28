import {
  createCatalog,
  matches,
  type ComponentContract,
  type Diagnostic,
  type DocNode,
  type DocumentTree,
  type PendingPlaceholder,
  type RangeInSource
} from '@intelligent-md/core'
import { parseBlocks } from './blocks.ts'
import { report, type ParseState } from './validate.ts'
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
  placeholders: PendingPlaceholder[];
  diagnostics: Diagnostic[]
}

function resolveActions(state: ParseState) {
  // Resolve after collecting IDs so a button may precede its target. Availability
  // of views, services and live targets is deliberately not inferred here.
  for (const node of state.actionHolders) {
    const [target, action] = node.action?.split('.') ?? []
    const contract = state.ids.get(target)
    if (node.action && !contract) continue
    const actions = contract?.actions ?? {}
    if (!node.action || !Object.hasOwn(actions, action) || !matches(actions[action], node.args ?? {})) {
      const fields = state.attributesByNode.get(node)!
      report(state, 'INVALID_ACTION', 'Action or arguments do not match contract', fields.get('args') ?? fields.get('action')!, 'disable')
      delete node.action
      delete node.args
    }
  }
}

function indexRanges(state: ParseState, ranges: Map<string, RangeInSource>, nodes: DocNode[], parent: string) {
  nodes.forEach((n, i) => {
    const path = `${parent}.children[${i}]`
    ranges.set(path, state.locations.get(n)!)
    if (n.type === 'component') {
      for (const [key, range] of state.attributesByNode.get(n)!) ranges.set(`${path}.${key}`, range)
    }
    if ('children' in n) indexRanges(state, ranges, n.children, path)
  })
}

function parsePrefix(input: ParseInput, budget: Required<ParseLimits>, truncated: boolean): ParseResult {
  const contracts = createCatalog(input.catalog)
  const state: ParseState = {
    source: input.source,
    format: input.format,
    final: input.final,
    truncated,
    recoverDisplayProps: input.recoverDisplayProps ?? false,
    budget,
    contracts,
    markers: scan(input.source, input.format, input.final, name => Boolean(contracts.get(name)?.layout)),
    locations: new Map(),
    attributesByNode: new Map(),
    diagnostics: [],
    pending: [],
    placeholders: [],
    ids: new Map(),
    actionHolders: []
  }
  const tree: DocumentTree = {
    type: 'root',
    children: parseBlocks(state, {
      start: 0,
      end: input.source.length,
      first: 0,
      until: state.markers.length,
      depth: 0,
      preview: false,
      path: 'root'
    })
  }
  resolveActions(state)
  const ranges = new Map<string, RangeInSource>([['root', { start: 0, end: input.source.length }]])
  indexRanges(state, ranges, tree.children, 'root')
  state.diagnostics.sort((a, b) => a.range!.start - b.range!.start)
  return { tree, ranges, pending: state.pending, placeholders: state.placeholders, diagnostics: state.diagnostics }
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
    result.placeholders = []
    result.diagnostics.push({ code: 'INPUT_LIMIT', stage: 'parse', severity: 'warning', recovery: 'text', message: 'Remaining content exceeds parse length limit', range })
    return result
  }
  return parsePrefix(input, budget, false)
}
