import { isJson, isKey, matches, type ComponentContract, type Json } from '@intelligent-md/core'
import { copyJson, extractBlogAttrs, type ExtractedBlogAttrs } from './blog-attrs.ts'
import type { Handler, InstanceContext } from './instance.ts'
import { resolveMarkdownRoute, validateMarkdownRoutes, type MarkdownElement, type MarkdownRoutes, type ResolvedMarkdownRoute } from './markdown-routes.ts'
import { acceptsModelValue } from './nodes.ts'
import {
  applyAlignedProps,
  equalAlignedDomain,
  extractNumericSpec,
  intersectNumericSpecs,
  snapToNumericDomain,
  withinOwnNumericBounds,
  type AlignedNumericDomain,
  type BindingFallback,
  type NumericConstraintSpec
} from './numeric-binding.ts'
import { resolvePresets, type PresetInput, type PresetUI } from './preset.ts'
import { equal, register, type Binding, type ComponentRegistry } from './registration.ts'
import { scheduler, type Policy, type Scheduler } from './services.ts'

export { extractBlogAttrs, type ExtractedBlogAttrs }

export type BlogStoreOptions = Policy & {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes
  ui?: PresetUI
  layouts?: boolean
  bindingFallback?: BindingFallback
  initialState?: Record<string, Json>
  documentId?: string
}

export type BlogInstanceSpec = {
  key: string
  name: string
  id?: string
  bind?: string
  action?: string
  args?: Record<string, Json>
  props: Record<string, Json>
}

export type BlogSnapshot = Readonly<{
  version: number
  state: Readonly<Record<string, Json>>
}>

export type BlogStore = {
  readonly contracts: readonly ComponentContract[]
  readonly ui?: PresetUI
  binding(name: string): Binding
  markdown(element: MarkdownElement): ResolvedMarkdownRoute | undefined
  entries(): readonly [string, Binding][]
  mount(spec: BlogInstanceSpec): InstanceContext
  update(key: string, spec: Omit<BlogInstanceSpec, 'key' | 'name'>): void
  getLocalValue(key: string): Json | undefined
  getState(key: string): Json | undefined
  setState(key: string, value: Json): boolean
  alignProps(bind: string, name: string, props: Record<string, Json>): Record<string, Json>
  canDispatch(action: string | undefined, args: unknown): boolean
  dispatch(action: string, args: unknown): boolean
  getSnapshot(): BlogSnapshot
  subscribe(listener: () => void): () => void
  dispose(): void
}

type MountedInstance = {
  spec: BlogInstanceSpec
  binding: Binding
  ctx: InstanceContext
  handlers: Map<string, Handler>
  canCall(service: string): boolean
  localValue?: Json
  externalModelValue?: Json
}

type StoreInternal = {
  documentId: string
  services: Scheduler
  bindingFallback: BindingFallback
  state: Record<string, Json>
  mounted: Map<string, MountedInstance>
  targets: Map<string, MountedInstance>
  notify(): void
  setState(key: string, value: Json): boolean
  syncAligned(bind: string): boolean
  snapValue(entry: MountedInstance, value: number): number | null
  dispatch(action: string, args: unknown): boolean
}

function initBlogState(initialState: Record<string, Json> | undefined): Record<string, Json> {
  const state: Record<string, Json> = {}
  for (const [key, value] of Object.entries(initialState ?? {})) {
    if (isKey(key) && isJson(value)) state[key] = copyJson(value)
  }
  return state
}

function safeRun(fn: () => void) {
  try {
    fn()
  } catch { /* Isolate host callbacks. */ }
}

function checkActionRoute(
  targets: Map<string, MountedInstance>,
  action: string | undefined,
  args: unknown
): { run: Handler; input: Json } | undefined {
  if (!action) return undefined
  const parts = action.split('.')
  if (parts.length !== 2 || !parts.every(isKey)) return undefined
  const target = targets.get(parts[0])
  if (!target) return undefined
  const run = target.handlers.get(parts[1])
  const schema = target.binding.contract.actions?.[parts[1]]
  const input = (args === undefined ? {} : args) as Json
  if (!run || !schema || !isJson(input) || !matches(schema, input)) return undefined
  const deps = target.binding.contract.requires?.actions?.[parts[1]]
  if (deps && deps.some(service => !target.canCall(service))) return undefined
  return { run, input }
}

function seedBoundState(internal: StoreInternal, entry: MountedInstance, notifyAfter: boolean) {
  const { bind, props } = entry.spec
  const { contract } = entry.binding
  if (!bind || !contract.model || Object.hasOwn(internal.state, bind)) return
  const initial = props[contract.model.prop]
  if (initial !== undefined && acceptsModelValue(contract, props, initial)) {
    internal.state[bind] = copyJson(initial)
    if (notifyAfter) internal.notify()
  }
}

function commitModelValue(internal: StoreInternal, entry: MountedInstance, value: Json): boolean {
  if (entry.spec.bind) return internal.setState(entry.spec.bind, value)
  entry.localValue = copyJson(value)
  internal.notify()
  return true
}

function trySnapBlogValue(
  internal: StoreInternal,
  entry: MountedInstance,
  shape: NonNullable<Binding['contract']['events']>[string],
  payload: Json
): boolean {
  const { contract } = entry.binding
  if (internal.bindingFallback !== 'snap' || typeof payload !== 'number') return false
  if (!withinOwnNumericBounds(contract, entry.spec.props, payload)) return false
  const snapped = internal.snapValue(entry, payload)
  if (snapped === null || !matches(shape, snapped) || !acceptsModelValue(contract, entry.spec.props, snapped)) return false
  return commitModelValue(internal, entry, snapped)
}

function emitEvent(
  internal: StoreInternal,
  entry: MountedInstance,
  event: string,
  rawPayload: unknown
): boolean {
  const { contract } = entry.binding
  const shape = contract.events?.[event]
  if (!shape) return false
  const isEmpty = shape.type === 'object' && Object.keys(shape.fields).length === 0
  const payload = rawPayload == null && isEmpty ? {} : rawPayload
  if (!isJson(payload) || !matches(shape, payload)) return false
  if (event === 'press' && entry.spec.action) return internal.dispatch(entry.spec.action, entry.spec.args)
  if (contract.model?.event !== event) return true
  if (acceptsModelValue(contract, entry.spec.props, payload) && commitModelValue(internal, entry, payload)) return true
  return trySnapBlogValue(internal, entry, shape, payload)
}

function mountInstance(internal: StoreInternal, bound: Binding, spec: BlogInstanceSpec): InstanceContext {
  const { contract } = bound
  const cleanup = new Set<() => void>()
  const handlers = new Map<string, Handler>()
  let active = true
  const current = () => active && internal.mounted.get(spec.key)?.ctx === ctx
  const scope = internal.services.scope(contract, internal.documentId, current, () => {})

  const ctx: InstanceContext = {
    call: scope.call,
    canCall: scope.canCall,
    handle(name, run) {
      if (!current()) return () => {}
      if (!Object.hasOwn(contract.actions ?? {}, name) || handlers.has(name)) {
        throw new RangeError('Invalid action registration')
      }
      handlers.set(name, run)
      internal.notify()
      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        if (handlers.delete(name) && current()) internal.notify()
      }
    },
    emit(event, rawPayload) {
      const entry = current() ? internal.mounted.get(spec.key) : undefined
      return entry ? emitEvent(internal, entry, event, rawPayload) : false
    },
    report() {},
    resolve() {},
    dispose() {
      if (!active) return
      active = false
      const entry = internal.mounted.get(spec.key)
      const prevBind = entry?.ctx === ctx ? entry.spec.bind : undefined
      if (entry?.ctx === ctx) {
        internal.mounted.delete(spec.key)
        if (entry.spec.id && internal.targets.get(entry.spec.id) === entry) internal.targets.delete(entry.spec.id)
      }
      const alignedChanged = prevBind ? internal.syncAligned(prevBind) : false
      const hadHandlers = handlers.size > 0
      handlers.clear()
      scope.close()
      for (const fn of [...cleanup].reverse()) safeRun(fn)
      cleanup.clear()
      if (hadHandlers || alignedChanged) internal.notify()
    },
    onDispose(fn) {
      if (!active) safeRun(fn)
      else cleanup.add(fn)
    }
  }

  internal.mounted.get(spec.key)?.ctx.dispose()
  const entry: MountedInstance = {
    spec: { ...spec, props: { ...spec.props } },
    binding: bound,
    ctx,
    handlers,
    canCall: scope.canCall,
    externalModelValue: contract.model ? spec.props[contract.model.prop] : undefined
  }
  internal.mounted.set(spec.key, entry)
  if (spec.id && !internal.targets.has(spec.id)) internal.targets.set(spec.id, entry)
  seedBoundState(internal, entry, false)
  if (spec.bind && internal.syncAligned(spec.bind)) internal.notify()
  return ctx
}

function updateInstance(internal: StoreInternal, key: string, next: Omit<BlogInstanceSpec, 'key' | 'name'>) {
  const entry = internal.mounted.get(key)
  if (!entry) return
  const prevId = entry.spec.id
  const prevBind = entry.spec.bind
  if (prevId !== next.id) {
    if (prevId && internal.targets.get(prevId) === entry) internal.targets.delete(prevId)
    if (next.id && !internal.targets.has(next.id)) internal.targets.set(next.id, entry)
  }
  const modelProp = entry.binding.contract.model?.prop
  if (modelProp && !equal(entry.externalModelValue, next.props[modelProp])) {
    entry.externalModelValue = next.props[modelProp]
    entry.localValue = undefined
  }
  entry.spec = { ...entry.spec, ...next, props: { ...next.props } }
  const alignedA = prevBind ? internal.syncAligned(prevBind) : false
  const alignedB = next.bind && next.bind !== prevBind ? internal.syncAligned(next.bind) : false
  if (alignedA || alignedB) internal.notify()
  seedBoundState(internal, entry, true)
}

export function createBlogStore(options: BlogStoreOptions = {}): BlogStore {
  const { presets, components, markdown, ui, layouts, bindingFallback = 'snap', initialState, documentId = 'blog', services: hostServices, ...policy } = options
  const resolved = resolvePresets(presets, { components, markdown, ui, services: hostServices, layouts })
  const services = scheduler({ ...policy, ...(resolved.services !== undefined ? { services: resolved.services } : {}) })
  const table = register(resolved.components, undefined, resolved.layouts)
  validateMarkdownRoutes(resolved.markdown, table)
  const contracts = Object.freeze(Array.from(table.values(), b => b.contract))
  const state = initBlogState(initialState)
  const mounted = new Map<string, MountedInstance>()
  const targets = new Map<string, MountedInstance>()
  const alignedDomains = new Map<string, AlignedNumericDomain>()
  const listeners = new Set<() => void>()
  let version = 0
  let snapshot: BlogSnapshot = Object.freeze({ version, state: Object.freeze({ ...state }) })

  function computeAlignedDomain(bind: string): AlignedNumericDomain | null {
    const specs: NumericConstraintSpec[] = []
    for (const inst of mounted.values()) {
      if (inst.spec.bind !== bind) continue
      const spec = extractNumericSpec(inst.binding.contract, inst.spec.props)
      if (!spec) return null
      specs.push(spec)
    }
    return specs.length >= 2 ? intersectNumericSpecs(specs) : null
  }

  function syncAligned(bind: string): boolean {
    if (bindingFallback !== 'snap') return false
    const prev = alignedDomains.get(bind) ?? null
    const next = computeAlignedDomain(bind)
    if (equalAlignedDomain(prev, next)) return false
    if (next) alignedDomains.set(bind, next)
    else alignedDomains.delete(bind)
    return true
  }

  function snapValue(entry: MountedInstance, value: number): number | null {
    const specs: NumericConstraintSpec[] = []
    if (entry.spec.bind) {
      for (const inst of mounted.values()) {
        if (inst.spec.bind !== entry.spec.bind) continue
        const spec = extractNumericSpec(inst.binding.contract, inst.spec.props)
        if (!spec) return null
        specs.push(spec)
      }
    } else {
      const spec = extractNumericSpec(entry.binding.contract, entry.spec.props)
      if (!spec) return null
      specs.push(spec)
    }
    const domain = intersectNumericSpecs(specs)
    return domain ? snapToNumericDomain(domain, value) : null
  }

  function notify() {
    version++
    snapshot = Object.freeze({ version, state: Object.freeze({ ...state }) })
    for (const listener of [...listeners]) safeRun(listener)
  }

  function setState(key: string, value: Json): boolean {
    if (!isKey(key) || !isJson(value)) return false
    for (const inst of mounted.values()) {
      if (inst.spec.bind === key && !acceptsModelValue(inst.binding.contract, inst.spec.props, value)) return false
    }
    if (equal(state[key], value)) return true
    state[key] = copyJson(value)
    notify()
    return true
  }

  function dispatch(action: string, args: unknown): boolean {
    const route = checkActionRoute(targets, action, args)
    if (!route) return false
    try {
      void Promise.resolve(route.run(route.input)).catch(() => {})
      return true
    } catch {
      return false
    }
  }

  const internal: StoreInternal = { documentId, services, bindingFallback, state, mounted, targets, notify, setState, syncAligned, snapValue, dispatch }
  const binding = (name: string): Binding => {
    const entry = table.get(name)
    if (!entry) throw new RangeError(`Unknown component: ${name}`)
    return entry
  }

  return Object.freeze({
    contracts,
    ...(resolved.ui !== undefined ? { ui: resolved.ui } : {}),
    binding,
    markdown: element => resolveMarkdownRoute(element, resolved.markdown, name => table.get(name)),
    entries: () => [...table.entries()],
    mount: spec => mountInstance(internal, binding(spec.name), spec),
    update: (key, next) => updateInstance(internal, key, next),
    getLocalValue: key => mounted.get(key)?.localValue,
    getState: key => state[key],
    setState,
    alignProps(bind, name, props) {
      const next = { ...props }
      if (bindingFallback !== 'snap') return next
      const domain = alignedDomains.get(bind)
      if (!domain) return next
      applyAlignedProps(binding(name).contract, next, domain)
      return next
    },
    canDispatch: (action, args) => Boolean(checkActionRoute(targets, action, args)),
    dispatch,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispose() {
      for (const entry of [...mounted.values()]) entry.ctx.dispose()
      mounted.clear()
      targets.clear()
      listeners.clear()
    }
  })
}
