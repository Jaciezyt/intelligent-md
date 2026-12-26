import { isJson, isKey, matches, type ComponentContract, type Diagnostic, type DiagnosticEvent, type DocumentTree, type Json } from '@intelligent-md/core'
import { parse } from '@intelligent-md/parser'
import { equal, freeze, type Binding } from './registration.ts'
import { indexControls, project, type Control, type NodeInfo } from './nodes.ts'

export type { NodeInfo } from './nodes.ts'
export type OpenOptions = { documentId: string; format: 'mdx' | 'mdc'; initialState?: Record<string, Json> }
export type Snapshot = Readonly<{
  revision: number
  phase: 'open' | 'finished' | 'disposed'
  tree: DocumentTree
  state: Record<string, Json>
  nodes: Record<string, NodeInfo>
  diagnostics: readonly Diagnostic[]
}>
type RenderCode = 'INVALID_CONVERSION' | 'RENDER_FAILED'
export type InstanceContext = {
  emit(logicalEvent: string, payload: unknown): boolean
  report(code: RenderCode, field?: string): void
  resolve(code: RenderCode, field?: string): void
  dispose(): void
  onDispose(fn: () => void): void
}
export type Session = {
  append(chunk: string): void
  finish(): void
  getSnapshot(): Snapshot
  subscribe(listener: (next: Snapshot) => void): () => void
  setState(key: string, value: Json): void
  dispose(): void
  binding(name: string): Binding
  connect(key: string, version: number): InstanceContext
}

let serial = 0
function copy(value: Json): Json {
  return typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value
}

export function openSession({ documentId, format, initialState = {} }: OpenOptions,
  contracts: readonly ComponentContract[], binding: Session['binding'], remove: () => void,
  onDiagnostic?: (event: DiagnosticEvent) => void) {
  const prefix = String(++serial)
  const state: Record<string, Json> = {}
  for (const [key, value] of Object.entries(initialState)) {
    if (!isKey(key) || !isJson(value)) throw new TypeError(`Invalid initialState.${key}`)
    state[key] = copy(value)
  }
  let source = '', phase: Snapshot['phase'] = 'open'
  let tree: DocumentTree = { type: 'root', children: [] }
  let controls = new Map<string, Control>()
  const listeners = new Set<(next: Snapshot) => void>()
  const live = new Map<string, InstanceContext>()
  const reports = new Map<string, Diagnostic>()
  let active = new Map<string, Diagnostic>()
  let snapshot: Snapshot = freeze({ revision: 0, phase, tree, nodes: {}, state: { ...state }, diagnostics: [] })

  // A callback may report a render failure synchronously. Deliver revisions in order, never recursively.
  const pending: Array<() => void> = []
  let notifying = false
  function notify(fn: () => void) {
    pending.push(fn)
    if (notifying) return
    notifying = true
    try { while (pending.length) pending.shift()!() } finally { notifying = false }
  }
  function safe(fn: () => void) {
    try { fn() } catch { /* A host callback must not interrupt teardown or other listeners. */ }
  }
  function commit() {
    const nodes: Record<string, NodeInfo> = {}
    const issues = new Map(reports)
    const stale: InstanceContext[] = []
    for (const control of controls.values()) {
      const { path, node, key } = control
      const info = project(control, binding(node.name), state, issues)
      nodes[path] = info
      const old = snapshot.nodes[path]
      if (old && (info.version !== old.version || !info.available)) {
        const ctx = live.get(key)
        if (ctx) stale.push(ctx)
        for (const [id, d] of reports) {
          if (d.nodeKey === key && (d.stage === 'render' || d.code === 'INVALID_EVENT')) { reports.delete(id); issues.delete(id) }
        }
      }
    }
    const previous = active
    const changes: DiagnosticEvent[] = []
    const revision = snapshot.revision + 1
    for (const [id, diagnostic] of previous) {
      if (!issues.has(id) || issues.get(id)?.code !== diagnostic.code) changes.push({ documentId, revision, kind: 'resolved', diagnostic })
    }
    for (const [id, diagnostic] of issues) {
      if (previous.get(id)?.code !== diagnostic.code) changes.push({ documentId, revision, kind: 'added', diagnostic })
    }
    if (!changes.length && phase === snapshot.phase && equal(state, snapshot.state) && equal(nodes, snapshot.nodes)) return
    active = issues
    const next: Snapshot = freeze({ revision, phase, tree, nodes, state: { ...state }, diagnostics: [...issues.values()] })
    snapshot = next
    const recipients = [...listeners]
    notify(() => {
      for (const ctx of stale) ctx.dispose()
      for (const event of changes) safe(() => onDiagnostic?.(event))
      for (const listener of recipients) {
        if (!listeners.has(listener)) continue
        try { listener(next) } catch {
          // One host fault per session, not one more failure on each diagnostic revision.
          if (phase !== 'disposed' && !reports.has('subscriber')) {
            reports.set('subscriber', { code: 'SUBSCRIBER_FAILED', stage: 'state', severity: 'warning',
              recovery: 'keep', message: '快照订阅者执行失败' })
            commit()
          }
        }
      }
    })
  }

  function writable(key: string, value: Json): boolean {
    if (phase === 'disposed' || !isKey(key) || !isJson(value)) return false
    for (const c of controls.values()) {
      if (c.node.bind === key && snapshot.nodes[c.path].available && !c.accepts(value)) return false
    }
    return true
  }

  function connect(key: string, version: number): InstanceContext {
    const control = controls.get(key)
    const cleanup = new Set<() => void>()
    let disposed = false
    function current() {
      return !disposed && control && live.get(key) === ctx && phase === 'finished'
        && snapshot.nodes[control.path]?.available && binding(control.node.name).version === version
    }
    function report(code: RenderCode, field?: string, resolve = false) {
      if (!current()) return
      const id = JSON.stringify([key, code, field])
      if (resolve ? !reports.delete(id) : reports.has(id)) return
      if (!resolve) reports.set(id, { code, nodeKey: key, range: control?.range, stage: 'render', severity: 'error', recovery: 'retry',
        message: field ? `${code}: ${field}` : code })
      commit()
    }
    const ctx: InstanceContext = {
      emit(event, payload) {
        if (!control || !current() || snapshot.nodes[control.path].disabled) return false
        const { node, accepts, props } = control
        const { events, model } = binding(node.name).contract
        if (!events || !Object.hasOwn(events, event)) return false
        if (node.name === 'Button' && event === 'press' && payload == null) payload = {}
        const id = JSON.stringify([key, 'INVALID_EVENT', event])
        const update = model?.event === event
        if (!isJson(payload) || !matches(events[event], payload)
          || (update && (!accepts(payload) || (node.bind && !writable(node.bind, payload))))) {
          if (!reports.has(id)) {
            reports.set(id, { code: 'INVALID_EVENT', nodeKey: key, range: control.range, stage: 'state',
              severity: 'error', recovery: 'keep', message: `事件 ${event} 的值与契约或绑定约束不符` })
            commit()
          }
          return false
        }
        const resolved = reports.delete(id)
        if (update) {
          if (node.bind) state[node.bind] = copy(payload)
          else props[model.prop] = copy(payload)
        } else if (!resolved) return true
        commit()
        return true
      },
      report,
      resolve(code, field) { report(code, field, true) },
      dispose() {
        if (disposed) return
        disposed = true
        if (live.get(key) === ctx) live.delete(key)
        for (const fn of cleanup) safe(fn)
        cleanup.clear()
      },
      onDispose(fn) { if (disposed) safe(fn); else cleanup.add(fn) }
    }
    if (control && snapshot.nodes[control.path]?.available && snapshot.nodes[control.path].version === version
      && binding(control.node.name).version === version) {
      const prior = live.get(key)
      live.set(key, ctx)
      prior?.dispose()
    } else ctx.dispose()
    return ctx
  }

  const session: Session = {
    binding, connect,
    append(chunk) { if (phase === 'open') source += chunk },
    finish() {
      if (phase !== 'open') return
      const result = parse({ source, format, catalog: contracts, final: true })
      controls = indexControls(result, prefix, binding)
      for (const diagnostic of result.diagnostics) {
        reports.set(JSON.stringify([diagnostic.range?.start, diagnostic.code, diagnostic.message]), diagnostic)
      }
      tree = result.tree
      phase = 'finished'
      source = ''
      commit()
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (phase !== 'disposed') listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setState(key, value) {
      if (!writable(key, value) || equal(state[key], value)) return
      state[key] = copy(value)
      commit()
    },
    dispose() {
      if (phase === 'disposed') return
      phase = 'disposed'
      remove()
      source = ''
      controls.clear()
      tree = { type: 'root', children: [] }
      for (const key of Object.keys(state)) delete state[key]
      reports.clear()
      for (const ctx of live.values()) ctx.dispose()
      commit()
      listeners.clear()
    }
  }
  return { session, refresh() { if (phase === 'finished') commit() } }
}
