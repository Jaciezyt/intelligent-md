import type { Scheduler, ServiceCode } from './services.ts'
import { isJson, isKey, matches, type ComponentContract, type Diagnostic, type DiagnosticEvent, type DocumentTree, type Json, type RangeInSource } from '@intelligent-md/core'
import { parse, parseLimits, type ParseLimits } from '@intelligent-md/parser'
import { equal, freeze, type Binding } from './registration.ts'
import { indexControls, project, type Control, type NodeInfo } from './nodes.ts'

export type { NodeInfo } from './nodes.ts'
export type OpenOptions = {
  documentId: string;
  format: 'mdx' | 'mdc';
  initialState?: Record<string, Json>;
  limits?: ParseLimits
  recoverDisplayProps?: boolean
}
export type Snapshot = Readonly<{
  revision: number
  inputVersion: number
  pending: readonly RangeInSource[]
  phase: 'open' | 'finished' | 'disposed'
  tree: DocumentTree
  state: Record<string, Json>
  nodes: Record<string, NodeInfo>
  diagnostics: readonly Diagnostic[]
}>
type RenderCode = 'INVALID_CONVERSION' | 'RENDER_FAILED'
type Handler = (input: Json) => void | Promise<void>
export type InstanceContext = Pick<ReturnType<Scheduler['scope']>, 'call' | 'canCall'> & {
  handle(name: string, run: Handler): () => void
  emit(logicalEvent: string, payload: unknown): boolean
  report(code: RenderCode, field?: string): void
  resolve(code: RenderCode, field?: string): void
  dispose(): void
  onDispose(fn: () => void): void
}
export type Session = {
  readonly contracts: readonly ComponentContract[]
  append(chunk: string): void | 'SESSION_FINISHED' | 'SESSION_DISPOSED'
  flush(): void
  finish(): void
  getSnapshot(): Snapshot
  instances(): ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>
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

export function openSession({ documentId, format, initialState = {}, limits, recoverDisplayProps }: OpenOptions,
  services: Scheduler, contracts: readonly ComponentContract[], binding: Session['binding'], remove: () => void,
  onDiagnostic?: (event: DiagnosticEvent) => void) {
  const budget = parseLimits(limits)
  const prefix = String(++serial)
  const state: Record<string, Json> = {}
  for (const [key, value] of Object.entries(initialState)) {
    if (!isKey(key) || !isJson(value)) throw new TypeError(`Invalid initialState.${key}`)
    state[key] = copy(value)
  }
  let source = ''
  let phase: Snapshot['phase'] = 'open'
  let tree: DocumentTree = { type: 'root', children: [] }
  let controls = new Map<string, Control>()
  const listeners = new Set<(next: Snapshot) => void>()
  const live = new Map<string, InstanceContext>()
  const generations = new Map<string, number>()
  const handlers = new Map<InstanceContext, Map<string, Handler>>()
  const targets = new Map<string, Control>()
  function route(source: Control, nodes = snapshot.nodes) {
    const [id, name] = source.node.action!.split('.')
    const target = targets.get(id)
    if (!target || phase === 'disposed') return
    const ctx = live.get(target.key)
    const { contract, version } = binding(target.node.name)
    const run = ctx && handlers.get(ctx)?.get(name)
    const info = nodes[target.path]
    if (!run || info?.key !== target.key || info.version !== version || !info.available) return
    const input = source.node.args ?? {}
    if (!contract.actions || !Object.hasOwn(contract.actions, name) || !matches(contract.actions[name], input)) return
    const dependencies = contract.requires?.actions
    if (dependencies && Object.hasOwn(dependencies, name) && dependencies[name].some(service => !ctx.canCall(service))) return
    return { run, input, ctx }
  }
  const reports = new Map<string, Diagnostic>()
  let active = new Map<string, Diagnostic>()
  let inputVersion = 0
  let queued = false
  let committedLength = 0
  let ranges: RangeInSource[] = []
  let snapshot: Snapshot = freeze({ inputVersion, pending: [], revision: 0, phase, tree, nodes: {}, state: { ...state }, diagnostics: [] })

  // A callback may report a render failure synchronously. Deliver revisions in order, never recursively.
  const pending: Array<() => void> = []
  let notifying = false
  function notify(fn: () => void) {
    pending.push(fn)
    if (notifying) return
    notifying = true
    try {
      while (pending.length) pending.shift()!()
    } finally {
      notifying = false
    }
  }
  function safe(fn: () => void) {
    try {
      fn()
    } catch { /* A host callback must not interrupt teardown or other listeners. */ }
  }
  function commit(bindingsChanged = false) {
    const nodes: Record<string, NodeInfo> = {}
    const issues = new Map(reports)
    const stale: InstanceContext[] = []
    const prior = new Map(Object.values(snapshot.nodes).map(info => [info.key, info]))
    for (const control of controls.values()) {
      const { path, node, key } = control
      const view = binding(node.name)
      const info = nodes[path] = project(control, view, state, issues)
      if (!info.available) continue
      for (const [field, deps] of Object.entries(view.contract.requires?.props ?? {})) {
        if (Object.hasOwn(info.props, field) && deps.some(name => !services.allows(view.contract, documentId, name))) {
          delete info.props[field]
          issues.set('dependency:' + key + ':' + field, { code: 'SERVICE_DENIED', stage: 'service', severity: 'warning', nodeKey: key, range: control.range, recovery: 'disable', message: `${node.name}.${field} 暂不可用` })
          if (view.contract.props[field].required || view.contract.model?.prop === field) info.available = false
        }
      }
    }
    // A button may precede its target. Route against this entire projection.
    for (const control of controls.values()) {
      const { path, node, key } = control
      const info = nodes[path]
      if (node.action) {
        info.disabled = !info.available || !route(control, nodes)
        if (phase === 'finished' && !targets.has(node.action.split('.')[0])) {
          issues.set('target:' + key, { code: 'UNKNOWN_TARGET', stage: 'action', severity: 'warning', nodeKey: key, range: control.range, recovery: 'disable', message: '动作目标不存在' })
        }
      }
      const old = prior.get(key)
      nodes[path] = old && equal(old, info) ? old : info
      if (old && info.version === old.version && info.available) prior.delete(key)
    }
    for (const key of prior.keys()) {
      const ctx = live.get(key)
      if (ctx) stale.push(ctx)
      for (const [id, d] of reports) {
        if (d.nodeKey === key && (d.stage === 'render' || d.stage === 'service' || d.stage === 'action' || d.code === 'INVALID_EVENT')) {
          reports.delete(id)
          issues.delete(id)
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
    if (!bindingsChanged && snapshot.inputVersion === inputVersion && !changes.length && phase === snapshot.phase && equal(state, snapshot.state) && equal(nodes, snapshot.nodes)) return
    active = issues
    const next: Snapshot = freeze({ revision, inputVersion, pending: ranges, phase, tree, nodes, state: { ...state }, diagnostics: [...issues.values()] })
    snapshot = next
    const recipients = [...listeners]
    notify(() => {
      for (const ctx of stale) ctx.dispose()
      for (const event of changes) safe(() => onDiagnostic?.(event))
      for (const listener of recipients) {
        if (!listeners.has(listener)) continue
        try {
          listener(next)
        } catch {
          // One host fault per session, not one more failure on each diagnostic revision.
          if (phase !== 'disposed' && !reports.has('subscriber')) {
            reports.set('subscriber', { code: 'SUBSCRIBER_FAILED', stage: 'state', severity: 'warning', recovery: 'keep', message: '快照订阅者执行失败' })
            commit()
          }
        }
      }
    })
  }

  function writable(key: string, value: Json): boolean {
    if (phase === 'disposed' || !isKey(key) || !isJson(value)) return false
    for (const c of controls.values()) {
      if (c.node.bind === key && snapshot.nodes[c.path]?.available && !c.accepts(value)) return false
    }
    return true
  }

  function connect(key: string, version: number): InstanceContext {
    const control = controls.get(key)
    const cleanup = new Set<() => void>()
    let disposed = false
    function current() {
      return !disposed && control && controls.get(key) === control && live.get(key) === ctx && phase !== 'disposed'
        && snapshot.nodes[control.path]?.available && binding(control.node.name).version === version
    }
    function report(code: RenderCode, field?: string, resolve = false) {
      if (!current()) return
      const id = JSON.stringify([key, code, field])
      if (resolve ? !reports.delete(id) : reports.has(id)) return
      if (!resolve) {
        reports.set(id, { code, nodeKey: key, range: control?.range, stage: 'render', severity: 'error', recovery: 'retry', message: field ? `${code}: ${field}` : code })
      }
      commit()
    }
    const contract = control ? binding(control.node.name).contract : { name: '', content: 'none' as const, props: {} }
    const actions = new Map<string, Handler>()
    let actionSequence = 0
    function issue(code: ServiceCode | 'ACTION_FAILED', field: string, resolve = false) {
      if (!current()) return
      const stage = code === 'ACTION_FAILED' ? 'action' : 'service'
      const id = JSON.stringify([key, stage, field])
      if (resolve) reports.delete(id)
      else reports.set(id, { code, nodeKey: key, range: control?.range, stage, severity: 'error', recovery: 'keep', message: code })
      commit()
    }
    const scope = services.scope(contract, documentId, () => !!current(), issue)
    const ctx: InstanceContext = {
      call: scope.call,
      canCall: scope.canCall,
      handle(name, run) {
        if (!current()) return () => {}
        if (!Object.hasOwn(contract.actions ?? {}, name) || actions.has(name)) throw new RangeError('Invalid action registration')
        actions.set(name, run)
        handlers.set(ctx, actions)
        commit()
        let stopped = false
        return () => {
          if (stopped) return
          stopped = true
          if (actions.delete(name) && current()) commit()
        }
      },
      emit(event, payload) {
        if (!control || !current() || snapshot.nodes[control.path]?.disabled) return false
        const { node, accepts, props } = control
        const { events, model } = binding(node.name).contract
        if (!events || !Object.hasOwn(events, event)) return false
        const eventShape = events[event]
        if (payload == null && eventShape.type === 'object' && Object.keys(eventShape.fields).length === 0) payload = {}
        const id = JSON.stringify([key, 'INVALID_EVENT', event])
        const update = model?.event === event
        if (!isJson(payload) || !matches(events[event], payload)
          || (update && (!accepts(payload) || (node.bind && !writable(node.bind, payload))))) {
          if (!reports.has(id)) {
            reports.set(id, { code: 'INVALID_EVENT', nodeKey: key, range: control.range, stage: 'state', severity: 'error', recovery: 'keep', message: `事件 ${event} 的值与契约或绑定约束不符` })
            commit()
          }
          return false
        }
        const resolved = reports.delete(id)
        if (event === 'press' && node.action) {
          const action = route(control)
          if (!action) {
            commit()
            return false
          }
          if (resolved) commit()
          const sequence = ++actionSequence
          const complete = (ok: boolean) => {
            if (sequence === actionSequence && current() && route(control)?.ctx === action.ctx) issue('ACTION_FAILED', event, ok)
          }
          try {
            void Promise.resolve(action.run(action.input)).then(() => complete(true), () => complete(false))
            return true
          } catch {
            complete(false)
            return false
          }
        }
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
        const changed = handlers.delete(ctx)
        actions.clear()
        scope.close()
        for (const fn of [...cleanup].reverse()) safe(fn)
        if (changed && phase !== 'disposed') commit()
        cleanup.clear()
      },
      onDispose(fn) {
        if (disposed) {
          safe(fn)
        } else {
          cleanup.add(fn)
        }
      }
    }
    if (control && snapshot.nodes[control.path]?.available && snapshot.nodes[control.path].version === version
      && binding(control.node.name).version === version) {
      const prior = live.get(key)
      live.set(key, ctx)
      generations.set(key, (generations.get(key) ?? 0) + 1)
      prior?.dispose()
    } else ctx.dispose()
    return ctx
  }

  // A manual flush and finish share the same ordered, DOM-independent commit path.
  function publish(final: boolean) {
    queued = false
    if (phase !== 'open' || (!final && committedLength === source.length)) return
    if (final) phase = 'finished'
    inputVersion++
    try {
      const result = parse({ source, format, catalog: contracts, final, limits: budget, recoverDisplayProps })
      const next = indexControls(result, prefix, binding)
      for (const [key, control] of next) {
        const old = controls.get(key)
        if (!old) continue
        const model = binding(control.node.name).contract.model
        if (model && !control.node.bind && Object.hasOwn(old.props, model.prop)) {
          control.props[model.prop] = old.props[model.prop]
        }
        // Connected listeners hold the original control, not its old tree path.
        next.set(key, Object.assign(old, control))
      }
      controls = next
      targets.clear()
      for (const c of next.values()) if (c.node.id) targets.set(c.node.id, c)
      for (const [id, d] of reports) {
        if (d.stage === 'parse' || d.stage === 'validate') reports.delete(id)
      }
      for (const diagnostic of result.diagnostics) {
        reports.set(JSON.stringify([diagnostic.range?.start, diagnostic.code, diagnostic.message]), diagnostic)
      }
      tree = result.tree
      ranges = result.pending
      committedLength = source.length
    } catch {
      const range = { start: committedLength, end: source.length }
      reports.set('parse-failure', { code: 'PARSE_FAILED', stage: 'parse', range, severity: 'error', recovery: 'text', message: '新增片段解析失败' })
      ranges = final ? [] : [range]
      if (final && range.start < range.end) {
        tree = { type: 'root', children: [
          ...tree.children, { type: 'text', value: source.slice(range.start) }
        ] }
      }
    }
    if (final) source = ''
    commit()
  }

  const session: Session = {
    contracts,
    binding,
    connect,
    append(chunk) {
      if (phase !== 'open') return phase === 'finished' ? 'SESSION_FINISHED' : 'SESSION_DISPOSED'
      if (typeof chunk !== 'string') throw new TypeError('Expected a decoded string')
      if (!chunk) return
      source += chunk
      if (queued) return
      queued = true
      const scheduledAt = inputVersion
      void Promise.resolve().then(() => {
        if (queued && scheduledAt === inputVersion) {
          publish(false)
        }
      })
    },
    flush() { publish(false) },
    finish() { publish(true) },
    getSnapshot: () => snapshot,
    instances: () => Array.from(live, ([key, ctx]) => ({
      key,
      generation: generations.get(key)!,
      actions: [...(handlers.get(ctx)?.keys() ?? [])]
    })),
    subscribe(listener) {
      if (phase !== 'disposed') listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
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
      queued = false
      ranges = []
      controls.clear()
      generations.clear()
      targets.clear()
      tree = { type: 'root', children: [] }
      for (const key of Object.keys(state)) delete state[key]
      reports.clear()
      for (const ctx of live.values()) ctx.dispose()
      commit()
      notify(() => {
        listeners.clear()
      })
    }
  }
  return { session, refresh(bindingsChanged = false) {
    if (phase !== 'disposed') {
      commit(bindingsChanged)
    }
  } }
}
