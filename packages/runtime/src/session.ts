import type { Scheduler } from './services.ts'
import { isJson, isKey, type ComponentContract, type Diagnostic, type DiagnosticEvent, type DialectsConfig, type DocumentTree, type Json, type PendingPlaceholder, type RangeInSource } from '@intelligent-md/core'
import { parse, parseLimits, type ImagePolicy, type ParseLimits } from '@intelligent-md/parser'
import { exportSnapshot, type SessionExportOptions } from './export.ts'
import type { MarkdownElement, ResolvedMarkdownRoute } from './markdown-routes.ts'
import type { PresetUI } from './preset.ts'
import { equal, freeze, type Binding } from './registration.ts'
import { indexControls, type Control, type NodeInfo } from './nodes.ts'
import { extractNumericSpec, intersectNumericSpecs, snapToNumericDomain, type BindingFallback, type NumericConstraintSpec } from './numeric-binding.ts'
import { createInstanceContext, type Handler, type InstanceContext, type InstanceHost } from './instance.ts'
import { collectStale, diffDiagnostics, projectNodes, reconcileControls } from './reconcile.ts'

export type { NodeInfo } from './nodes.ts'
export type { InstanceContext } from './instance.ts'
export type { PendingPlaceholder } from '@intelligent-md/core'
export type OpenOptions = {
  documentId: string
  format: 'mdx' | 'mdc'
  initialState?: Record<string, Json>
  limits?: ParseLimits
  recoverDisplayProps?: boolean
  images?: ImagePolicy
  dialects?: DialectsConfig
  bindingFallback?: BindingFallback
}
export type Snapshot = Readonly<{
  revision: number
  inputVersion: number
  pending: readonly RangeInSource[]
  placeholders: readonly PendingPlaceholder[]
  phase: 'open' | 'finished' | 'disposed'
  tree: DocumentTree
  state: Record<string, Json>
  nodes: Record<string, NodeInfo>
  diagnostics: readonly Diagnostic[]
}>
export type Session = {
  readonly contracts: readonly ComponentContract[]
  readonly ui?: PresetUI
  append(chunk: string): void | 'SESSION_FINISHED' | 'SESSION_DISPOSED'
  flush(): void
  finish(): void
  getSnapshot(): Snapshot
  export(options?: SessionExportOptions): string
  instances(): ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>
  subscribe(listener: (next: Snapshot) => void): () => void
  setState(key: string, value: Json): void
  dispose(): void
  binding(name: string): Binding
  markdown(element: MarkdownElement): ResolvedMarkdownRoute | undefined
  connect(key: string, version: number): InstanceContext
}

export type SessionEnv = {
  options: OpenOptions
  services: Scheduler
  contracts: readonly ComponentContract[]
  ui?: PresetUI
  binding: Session['binding']
  markdown: Session['markdown']
  remove: () => void
  onDiagnostic?: (event: DiagnosticEvent) => void
}

type SessionRuntime = {
  env: SessionEnv
  budget: Required<ParseLimits>
  prefix: string
  host: InstanceHost
  listeners: Set<(next: Snapshot) => void>
  notify: (fn: () => void) => void
  source: string
  phase: Snapshot['phase']
  tree: DocumentTree
  active: Map<string, Diagnostic>
  inputVersion: number
  queued: boolean
  committedLength: number
  ranges: RangeInSource[]
  placeholders: PendingPlaceholder[]
  snapshot: Snapshot
}

let serial = 0
function copy(value: Json): Json {
  return typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value
}

function safe(fn: () => void) {
  try {
    fn()
  } catch { /* A host callback must not interrupt teardown or other listeners. */ }
}

function initState(initialState: Record<string, Json>): Record<string, Json> {
  const state: Record<string, Json> = {}
  for (const [key, value] of Object.entries(initialState)) {
    if (!isKey(key) || !isJson(value)) throw new TypeError(`Invalid initialState.${key}`)
    state[key] = copy(value)
  }
  return state
}

function createNotifier() {
  const pending: Array<() => void> = []
  let notifying = false
  return function notify(fn: () => void) {
    pending.push(fn)
    if (notifying) return
    notifying = true
    try {
      while (pending.length) pending.shift()!()
    } finally {
      notifying = false
    }
  }
}

function filterPlaceholders(host: InstanceHost, raw: readonly PendingPlaceholder[]): PendingPlaceholder[] {
  return raw.map(item => {
    const view = host.binding(item.name)
    const deps = view.contract.requires?.props
    if (!deps) return item
    const props = { ...item.props }
    for (const [field, services] of Object.entries(deps)) {
      if (Object.hasOwn(props, field) && services.some(name => !host.services.allows(view.contract, host.documentId, name))) {
        delete props[field]
      }
    }
    return { ...item, props }
  })
}

function commitSession(rt: SessionRuntime, bindingsChanged = false) {
  const issues = new Map(rt.host.reports)
  const { nodes, staleKeys } = projectNodes(rt.host, issues)
  const stale = collectStale(rt.host, staleKeys, issues)
  const placeholders = rt.phase === 'open' ? filterPlaceholders(rt.host, rt.placeholders) : []
  const revision = rt.snapshot.revision + 1
  const changes = diffDiagnostics(rt.env.options.documentId, revision, rt.active, issues)
  const unchanged = !bindingsChanged && rt.snapshot.inputVersion === rt.inputVersion && !changes.length
    && rt.phase === rt.snapshot.phase && equal(rt.host.state, rt.snapshot.state) && equal(nodes, rt.snapshot.nodes)
    && equal(placeholders, rt.snapshot.placeholders)
  if (unchanged) return
  rt.active = issues
  const next: Snapshot = freeze({
    revision,
    inputVersion: rt.inputVersion,
    pending: rt.ranges,
    placeholders,
    phase: rt.phase,
    tree: rt.tree,
    nodes,
    state: { ...rt.host.state },
    diagnostics: [...issues.values()]
  })
  rt.snapshot = next
  const recipients = [...rt.listeners]
  rt.notify(() => {
    for (const ctx of stale) ctx.dispose()
    for (const event of changes) safe(() => rt.env.onDiagnostic?.(event))
    for (const listener of recipients) {
      if (!rt.listeners.has(listener)) continue
      try {
        listener(next)
      } catch {
        if (rt.phase !== 'disposed' && !rt.host.reports.has('subscriber')) {
          rt.host.reports.set('subscriber', { code: 'SUBSCRIBER_FAILED', stage: 'state', severity: 'warning', recovery: 'keep', message: 'Snapshot subscriber failed' })
          commitSession(rt)
        }
      }
    }
  })
}

function publishSession(rt: SessionRuntime, final: boolean) {
  rt.queued = false
  if (rt.phase !== 'open' || (!final && rt.committedLength === rt.source.length)) return
  if (final) rt.phase = 'finished'
  rt.inputVersion++
  try {
    const { format, recoverDisplayProps, images, dialects } = rt.env.options
    const result = parse({ source: rt.source, format, catalog: rt.env.contracts, final, limits: rt.budget, recoverDisplayProps, images, dialects })
    reconcileControls(rt.host, indexControls(result, rt.prefix, rt.env.binding))
    for (const [id, d] of rt.host.reports) {
      if (d.stage === 'parse' || d.stage === 'validate') rt.host.reports.delete(id)
    }
    for (const diagnostic of result.diagnostics) {
      rt.host.reports.set(JSON.stringify([diagnostic.range?.start, diagnostic.code, diagnostic.message]), diagnostic)
    }
    rt.tree = result.tree
    rt.ranges = result.pending
    rt.placeholders = result.placeholders
    rt.committedLength = rt.source.length
  } catch {
    const range = { start: rt.committedLength, end: rt.source.length }
    rt.host.reports.set('parse-failure', { code: 'PARSE_FAILED', stage: 'parse', range, severity: 'error', recovery: 'text', message: 'Failed to parse appended chunk' })
    rt.ranges = final ? [] : [range]
    rt.placeholders = []
    if (final && range.start < range.end) {
      rt.tree = { type: 'root', children: [...rt.tree.children, { type: 'text', value: rt.source.slice(range.start) }] }
    }
  }
  if (final) {
    rt.source = ''
    rt.placeholders = []
  }
  commitSession(rt)
}

function createSessionApi(rt: SessionRuntime): Session {
  const { env, host, listeners } = rt
  return {
    contracts: env.contracts,
    ...(env.ui !== undefined ? { ui: env.ui } : {}),
    binding: env.binding,
    markdown: env.markdown,
    connect: (key, version) => createInstanceContext(host, key, version),
    append(chunk) {
      if (rt.phase !== 'open') return rt.phase === 'finished' ? 'SESSION_FINISHED' : 'SESSION_DISPOSED'
      if (typeof chunk !== 'string') throw new TypeError('Expected a decoded string')
      if (!chunk) return
      rt.source += chunk
      if (rt.queued) return
      rt.queued = true
      const scheduledAt = rt.inputVersion
      void Promise.resolve().then(() => {
        if (rt.queued && scheduledAt === rt.inputVersion) publishSession(rt, false)
      })
    },
    flush() { publishSession(rt, false) },
    finish() { publishSession(rt, true) },
    getSnapshot: () => rt.snapshot,
    export: (options = {}) => exportSnapshot(rt.snapshot, env.contracts, env.options.format, options),
    instances: () => Array.from(host.live, ([key, ctx]) => ({
      key,
      generation: host.generations.get(key)!,
      actions: [...(host.handlers.get(ctx)?.keys() ?? [])]
    })),
    subscribe(listener) {
      if (rt.phase !== 'disposed') listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setState(key, value) {
      if (!host.writable(key, value) || equal(host.state[key], value)) return
      host.state[key] = copy(value)
      host.clearBindInvalidEvents(key)
      commitSession(rt)
    },
    dispose() {
      if (rt.phase === 'disposed') return
      rt.phase = 'disposed'
      env.remove()
      rt.source = ''
      rt.queued = false
      rt.ranges = []
      rt.placeholders = []
      host.controls.clear()
      host.generations.clear()
      host.targets.clear()
      rt.tree = { type: 'root', children: [] }
      for (const key of Object.keys(host.state)) delete host.state[key]
      host.reports.clear()
      for (const ctx of host.live.values()) ctx.dispose()
      commitSession(rt)
      rt.notify(() => {
        listeners.clear()
      })
    }
  }
}

export function openSession(env: SessionEnv) {
  const state = initState(env.options.initialState ?? {})
  const host: InstanceHost = {
    documentId: env.options.documentId,
    services: env.services,
    binding: env.binding,
    getPhase: () => rt.phase,
    getNodes: () => rt.snapshot.nodes,
    controls: new Map(),
    targets: new Map(),
    state,
    reports: new Map(),
    live: new Map(),
    generations: new Map(),
    handlers: new Map<InstanceContext, Map<string, Handler>>(),
    bindingFallback: env.options.bindingFallback ?? 'snap',
    writable(key, value) {
      if (rt.phase === 'disposed' || !isKey(key) || !isJson(value)) return false
      for (const c of host.controls.values()) {
        if (c.node.bind === key && rt.snapshot.nodes[c.path]?.available && !c.accepts(value)) return false
      }
      return true
    },
    snapBoundValue(control: Control, value: number) {
      const specs: NumericConstraintSpec[] = []
      if (control.node.bind) {
        for (const c of host.controls.values()) {
          if (c.node.bind !== control.node.bind || !rt.snapshot.nodes[c.path]?.available) continue
          const spec = extractNumericSpec(env.binding(c.node.name).contract, c.props)
          if (!spec) return null
          specs.push(spec)
        }
      } else {
        const spec = extractNumericSpec(env.binding(control.node.name).contract, control.props)
        if (!spec) return null
        specs.push(spec)
      }
      const domain = intersectNumericSpecs(specs)
      return domain ? snapToNumericDomain(domain, value) : null
    },
    clearBindInvalidEvents(bind: string) {
      let cleared = false
      for (const c of host.controls.values()) {
        if (c.node.bind !== bind) continue
        const event = env.binding(c.node.name).contract.model?.event
        if (event && host.reports.delete(JSON.stringify([c.key, 'INVALID_EVENT', event]))) cleared = true
      }
      return cleared
    },
    copy,
    safe,
    commit: () => commitSession(rt)
  }
  const rt: SessionRuntime = {
    env,
    budget: parseLimits(env.options.limits),
    prefix: String(++serial),
    host,
    listeners: new Set(),
    notify: createNotifier(),
    source: '',
    phase: 'open',
    tree: { type: 'root', children: [] },
    active: new Map(),
    inputVersion: 0,
    queued: false,
    committedLength: 0,
    ranges: [],
    placeholders: [],
    snapshot: freeze({ inputVersion: 0, pending: [], placeholders: [], revision: 0, phase: 'open', tree: { type: 'root', children: [] }, nodes: {}, state: { ...state }, diagnostics: [] })
  }
  return {
    session: createSessionApi(rt),
    refresh(bindingsChanged = false) {
      if (rt.phase !== 'disposed') commitSession(rt, bindingsChanged)
    }
  }
}
