import {
  createCatalog,
  matches,
  resolveDialects,
  type ComponentContract,
  type Diagnostic,
  type DialectsConfig,
  type DocNode,
  type DocumentTree,
  type PendingPlaceholder,
  type RangeInSource
} from '@intelligent-md/core'
import { parseBlocks } from './blocks.ts'
import { extractFrontmatter } from './frontmatter.ts'
import type { ImagePolicy } from './markdown.ts'
import { report, type ParseState } from './validate.ts'
import { scan } from './scan.ts'
import { parseLimits, type ParseLimits } from './limits.ts'
export { parseLimits, type ParseLimits } from './limits.ts'
export type { ImageInfo, ImagePolicy, ImageResolver } from './markdown.ts'
export {
  convert,
  serialize,
  type ActionFallback,
  type ConvertInput,
  type ConvertResult,
  type ImportSpec,
  type MdcPropsStyle,
  type SerializeMode,
  type SerializeOptions,
  type WrapperSpec
} from './serialize.ts'

export type ParseInput = {
  limits?: ParseLimits
  /** Accept common model formatting mistakes on local presentation fields only. */
  recoverDisplayProps?: boolean
  /** Control or resolve Markdown `![alt](url)` images. Defaults to true (safe HTTP(S) & relative URLs). */
  images?: ImagePolicy
  /** Opt-in Markdown dialect extensions (GitHub alerts, Obsidian callouts, containers, MkDocs, kbd, mark, codeMeta). */
  dialects?: DialectsConfig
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
  const fm = extractFrontmatter(input.source, input.final, budget.maxPendingLength)
  const state: ParseState = {
    source: input.source,
    format: input.format,
    final: input.final,
    truncated,
    recoverDisplayProps: input.recoverDisplayProps ?? false,
    images: input.images,
    dialects: resolveDialects(input.dialects),
    budget,
    contracts,
    markers: fm.pending
      ? []
      : scan(input.source, input.format, input.final, name => Boolean(contracts.get(name)?.layout), fm.bodyStart),
    locations: new Map(),
    attributesByNode: new Map(),
    diagnostics: fm.diagnostic ? [fm.diagnostic] : [],
    pending: fm.pending ? [fm.pending] : [],
    placeholders: [],
    ids: new Map(),
    actionHolders: []
  }
  const children = fm.pending
    ? []
    : parseBlocks(state, {
      start: fm.bodyStart,
      end: input.source.length,
      first: 0,
      until: state.markers.length,
      depth: 0,
      preview: false,
      path: 'root'
    })
  const tree: DocumentTree = {
    type: 'root',
    ...(fm.frontmatter ? { frontmatter: fm.frontmatter } : {}),
    children
  }
  resolveActions(state)
  const ranges = new Map<string, RangeInSource>([['root', { start: 0, end: input.source.length }]])
  if (fm.range) ranges.set('root.frontmatter', fm.range)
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
