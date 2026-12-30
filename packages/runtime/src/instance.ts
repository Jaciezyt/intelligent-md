import { isJson, matches, type Diagnostic, type Json } from '@intelligent-md/core'
import type { Control, NodeInfo } from './nodes.ts'
import { withinOwnNumericBounds, type BindingFallback } from './numeric-binding.ts'
import type { Binding } from './registration.ts'
import type { Scheduler, ServiceCode } from './services.ts'

export type RenderCode = 'INVALID_CONVERSION' | 'RENDER_FAILED'
export type Handler = (input: Json) => void | Promise<void>
export type InstanceContext = Pick<ReturnType<Scheduler['scope']>, 'call' | 'canCall'> & {
  handle(name: string, run: Handler): () => void
  emit(logicalEvent: string, payload: unknown): boolean
  report(code: RenderCode, field?: string): void
  resolve(code: RenderCode, field?: string): void
  dispose(): void
  onDispose(fn: () => void): void
}

export type ActionRoute = { run: Handler; input: Json; ctx: InstanceContext }

export type InstanceHost = {
  documentId: string
  services: Scheduler
  binding(name: string): Binding
  getPhase(): 'open' | 'finished' | 'disposed'
  getNodes(): Record<string, NodeInfo>
  controls: Map<string, Control>
  targets: Map<string, Control>
  state: Record<string, Json>
  reports: Map<string, Diagnostic>
  live: Map<string, InstanceContext>
  generations: Map<string, number>
  handlers: Map<InstanceContext, Map<string, Handler>>
  bindingFallback: BindingFallback
  writable(key: string, value: Json): boolean
  snapBoundValue(control: Control, value: number): number | null
  clearBindInvalidEvents(bind: string): boolean
  copy(value: Json): Json
  safe(fn: () => void): void
  commit(): void
}

function isActionAuthorized(contract: Binding['contract'], name: string, input: Json, ctx: InstanceContext): boolean {
  if (!contract.actions || !Object.hasOwn(contract.actions, name) || !matches(contract.actions[name], input)) return false
  const deps = contract.requires?.actions
  return !deps || !Object.hasOwn(deps, name) || deps[name].every(service => ctx.canCall(service))
}

export function routeAction(host: InstanceHost, source: Control, nodes = host.getNodes()): ActionRoute | undefined {
  const [id, name] = source.node.action!.split('.')
  const target = host.targets.get(id)
  if (!target || host.getPhase() === 'disposed') return undefined
  const ctx = host.live.get(target.key)
  const { contract, version } = host.binding(target.node.name)
  const run = ctx && host.handlers.get(ctx)?.get(name)
  const info = nodes[target.path]
  if (!run || !ctx || info?.key !== target.key || info.version !== version || !info.available) return undefined
  const input = source.node.args ?? {}
  return isActionAuthorized(contract, name, input, ctx) ? { run, input, ctx } : undefined
}

function normalizeEventPayload(contract: Binding['contract'], event: string, payload: unknown): unknown {
  const eventShape = contract.events![event]
  if (payload == null && eventShape.type === 'object' && Object.keys(eventShape.fields).length === 0) return {}
  return payload
}

type EventResolution =
  | { kind: 'commit'; value: Json }
  | { kind: 'keep' }
  | { kind: 'reject' }

function acceptsTarget(host: InstanceHost, control: Control, value: Json): boolean {
  return control.accepts(value) && (!control.node.bind || host.writable(control.node.bind, value))
}

function tryNumericFallback(
  host: InstanceHost,
  control: Control,
  contract: Binding['contract'],
  event: string,
  payload: Json
): EventResolution {
  if (host.bindingFallback === 'strict' || typeof payload !== 'number') return { kind: 'reject' }
  if (!withinOwnNumericBounds(contract, control.props, payload)) return { kind: 'reject' }
  if (host.bindingFallback === 'keep') return { kind: 'keep' }
  const snapped = host.snapBoundValue(control, payload)
  if (snapped === null || !matches(contract.events![event], snapped)) return { kind: 'reject' }
  return acceptsTarget(host, control, snapped) ? { kind: 'commit', value: snapped } : { kind: 'reject' }
}

function resolveEventPayload(host: InstanceHost, control: Control, event: string, payload: unknown): EventResolution {
  const contract = host.binding(control.node.name).contract
  if (!isJson(payload) || !matches(contract.events![event], payload)) return { kind: 'reject' }
  if (contract.model?.event !== event) return { kind: 'commit', value: payload }
  if (acceptsTarget(host, control, payload)) return { kind: 'commit', value: payload }
  return tryNumericFallback(host, control, contract, event, payload)
}

function createReporters(host: InstanceHost, key: string, control: Control | undefined, current: () => boolean) {
  function report(code: RenderCode, field?: string, resolve = false) {
    if (!current()) return
    const id = JSON.stringify([key, code, field])
    if (resolve ? !host.reports.delete(id) : host.reports.has(id)) return
    if (!resolve) {
      host.reports.set(id, {
        code,
        nodeKey: key,
        range: control?.range,
        stage: 'render',
        severity: 'error',
        recovery: 'retry',
        message: field ? `${code}: ${field}` : code
      })
    }
    host.commit()
  }
  function issue(code: ServiceCode | 'ACTION_FAILED', field: string, resolve = false) {
    if (!current()) return
    const stage = code === 'ACTION_FAILED' ? 'action' : 'service'
    const id = JSON.stringify([key, stage, field])
    if (resolve) host.reports.delete(id)
    else host.reports.set(id, { code, nodeKey: key, range: control?.range, stage, severity: 'error', recovery: 'keep', message: code })
    host.commit()
  }
  return { report, issue }
}

function createEmitter(
  host: InstanceHost,
  key: string,
  control: Control | undefined,
  current: () => boolean,
  issue: (code: ServiceCode | 'ACTION_FAILED', field: string, resolve?: boolean) => void
) {
  let actionSequence = 0
  function dispatchAction(nodeControl: Control, event: string, resolved: boolean): boolean {
    const action = routeAction(host, nodeControl)
    if (!action) {
      host.commit()
      return false
    }
    if (resolved) host.commit()
    const sequence = ++actionSequence
    const complete = (ok: boolean) => {
      if (sequence === actionSequence && current() && routeAction(host, nodeControl)?.ctx === action.ctx) {
        issue('ACTION_FAILED', event, ok)
      }
    }
    try {
      void Promise.resolve(action.run(action.input)).then(() => complete(true), () => complete(false))
      return true
    } catch {
      complete(false)
      return false
    }
  }
  function reportInvalidEvent(nodeControl: Control, id: string, event: string) {
    if (host.reports.has(id)) return
    host.reports.set(id, {
      code: 'INVALID_EVENT',
      nodeKey: key,
      range: nodeControl.range,
      stage: 'state',
      severity: 'error',
      recovery: 'keep',
      message: `Event ${event} value does not match contract or binding constraints`
    })
    host.commit()
  }
  return function emit(event: string, rawPayload: unknown): boolean {
    if (!control || !current() || host.getNodes()[control.path]?.disabled) return false
    const contract = host.binding(control.node.name).contract
    if (!contract.events || !Object.hasOwn(contract.events, event)) return false
    const payload = normalizeEventPayload(contract, event, rawPayload)
    const id = JSON.stringify([key, 'INVALID_EVENT', event])
    const outcome = resolveEventPayload(host, control, event, payload)
    if (outcome.kind === 'reject') {
      reportInvalidEvent(control, id, event)
      return false
    }
    if (outcome.kind === 'keep') {
      if (host.reports.delete(id)) host.commit()
      return false
    }
    const resolved = host.reports.delete(id)
    if (event === 'press' && control.node.action) return dispatchAction(control, event, resolved)
    if (contract.model?.event === event) {
      if (control.node.bind) {
        host.state[control.node.bind] = host.copy(outcome.value)
        host.clearBindInvalidEvents(control.node.bind)
      } else {
        control.props[contract.model.prop] = host.copy(outcome.value)
      }
    } else if (!resolved) return true
    host.commit()
    return true
  }
}

export function createInstanceContext(host: InstanceHost, key: string, version: number): InstanceContext {
  const control = host.controls.get(key)
  const cleanup = new Set<() => void>()
  const actions = new Map<string, Handler>()
  let disposed = false

  const current = () => !disposed && Boolean(control) && host.controls.get(key) === control
    && host.live.get(key) === ctx && host.getPhase() !== 'disposed'
    && Boolean(host.getNodes()[control!.path]?.available)
    && host.binding(control!.node.name).version === version

  const { report, issue } = createReporters(host, key, control, current)
  const contract = control ? host.binding(control.node.name).contract : { name: '', content: 'none' as const, props: {} }
  const scope = host.services.scope(contract, host.documentId, current, issue)
  const emit = createEmitter(host, key, control, current, issue)

  const ctx: InstanceContext = {
    call: scope.call,
    canCall: scope.canCall,
    emit,
    report,
    resolve(code, field) {
      report(code, field, true)
    },
    handle(name, run) {
      if (!current()) return () => {}
      if (!Object.hasOwn(contract.actions ?? {}, name) || actions.has(name)) throw new RangeError('Invalid action registration')
      actions.set(name, run)
      host.handlers.set(ctx, actions)
      host.commit()
      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        if (actions.delete(name) && current()) host.commit()
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (host.live.get(key) === ctx) host.live.delete(key)
      const changed = host.handlers.delete(ctx)
      actions.clear()
      scope.close()
      const tasks = [...cleanup]
      cleanup.clear()
      for (const fn of tasks.reverse()) host.safe(fn)
      if (changed && host.getPhase() !== 'disposed') host.commit()
    },
    onDispose(fn) {
      if (disposed) host.safe(fn)
      else cleanup.add(fn)
    }
  }

  const ready = Boolean(control && host.getPhase() !== 'disposed' && host.getNodes()[control.path]?.available
    && host.binding(control.node.name).version === version)
  if (ready) {
    host.live.get(key)?.dispose()
    host.live.set(key, ctx)
    host.generations.set(key, (host.generations.get(key) ?? 0) + 1)
  } else ctx.dispose()
  return ctx
}
