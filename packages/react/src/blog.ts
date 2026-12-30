import {
  createContext,
  createElement as h,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type ElementType,
  type ReactNode
} from 'react'
import type { Json } from '@intelligent-md/core'
import {
  createBlogStore,
  extractBlogAttrs,
  layouts,
  type Binding,
  type BlogStore,
  type BlogStoreOptions,
  type InstanceContext,
  type LayoutName
} from '@intelligent-md/runtime'
import { ComponentsProvider, LibraryStore, type UILibrary } from './components.ts'
import { InstanceContextProvider } from './control.ts'
import { toHandlerKey } from './events.ts'
import { renderLayout } from './layout.ts'
import { collectMDXMarkdownComponents } from './markdown-elements.ts'

export type BlogComponentProps = Record<string, unknown> & { children?: ReactNode }
export type BlogProviderProps = {
  initialState?: Record<string, Json>
  documentId?: string
  children?: ReactNode
}
export type MDXBlogOptions = Omit<BlogStoreOptions, 'ui'> & {
  ui?: UILibrary
}
export type MDXBlog = {
  Provider: ComponentType<BlogProviderProps>
  components: Readonly<Record<string, ComponentType<BlogComponentProps>>>
  useBlogStore(): BlogStore | null
  useBlogState(key: string): Json | undefined
}

const blogStoreContext = createContext<BlogStore | null>(null)

function createStandaloneLayout(name: LayoutName): ComponentType<BlogComponentProps> {
  const schema = layouts[name].props
  const LayoutComponent: ComponentType<BlogComponentProps> = ({ children, ...raw }) => {
    const props: Record<string, Json> = {}
    const extra: Record<string, unknown> = {}
    for (const [key, field] of Object.entries(schema)) {
      const value = raw[key]
      props[key] = (value !== undefined ? value : field.default) as Json
    }
    for (const [key, value] of Object.entries(raw)) {
      if (!Object.hasOwn(schema, key) && value !== undefined) extra[key] = value
    }
    return renderLayout(name, { props }, children, extra)
  }
  LayoutComponent.displayName = name
  return LayoutComponent
}

export const Stack = createStandaloneLayout('Stack')
export const Row = createStandaloneLayout('Row')
export const Grid = createStandaloneLayout('Grid')
export const Box = createStandaloneLayout('Box')
export const Spacer = createStandaloneLayout('Spacer')
export const Divider = createStandaloneLayout('Divider')

export const blogLayouts: Readonly<Record<LayoutName, ComponentType<BlogComponentProps>>> = Object.freeze({
  Stack,
  Row,
  Grid,
  Box,
  Spacer,
  Divider
})

class BlogInstanceBridge {
  real: InstanceContext | null = null
  private pendingDisposers = new Set<() => void>()
  readonly proxy: InstanceContext

  constructor() {
    this.proxy = {
      call: (service, input, opts) => {
        if (!this.real) return Promise.reject(new Error('SERVICE_DENIED'))
        return this.real.call(service, input, opts)
      },
      canCall: service => Boolean(this.real?.canCall(service)),
      handle: (name, run) => (this.real ? this.real.handle(name, run) : () => {}),
      emit: (event, payload) => Boolean(this.real?.emit(event, payload)),
      report: (code, field) => { this.real?.report(code, field) },
      resolve: (code, field) => { this.real?.resolve(code, field) },
      dispose: () => { this.real?.dispose() },
      onDispose: fn => {
        if (this.real) this.real.onDispose(fn)
        else this.pendingDisposers.add(fn)
      }
    }
  }

  attach(real: InstanceContext) {
    this.real = real
    for (const fn of this.pendingDisposers) real.onDispose(fn)
    this.pendingDisposers.clear()
  }

  detach() {
    const real = this.real
    this.real = null
    this.pendingDisposers.clear()
    real?.dispose()
  }
}

function encodeTargetProps(
  binding: Binding,
  props: Record<string, Json>,
  extra: Record<string, unknown>,
  disabled: boolean
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...extra }
  for (const [key, value] of Object.entries(props)) {
    const target = binding.props[key] ?? key
    const encoder = binding.encode[key]
    out[target] = encoder ? encoder(value) : value
  }
  if (disabled) out.disabled = true
  return out
}

function decodePayload(binding: Binding, name: string, payload: unknown): { ok: true; value: unknown } | { ok: false } {
  const decoder = binding.decode[name]
  const shape = binding.contract.events?.[name]
  const emptyObj = shape?.type === 'object' && Object.keys(shape.fields).length === 0
  try {
    if (decoder) return { ok: true, value: decoder(payload) }
    return { ok: true, value: emptyObj ? {} : payload }
  } catch {
    return { ok: false }
  }
}

function buildBlogHandlers(
  binding: Binding,
  bridge: BlogInstanceBridge,
  disabledRef: { current: boolean }
): Record<string, (payload?: unknown) => void> {
  const handlers: Record<string, (payload?: unknown) => void> = {}
  for (const name of Object.keys(binding.contract.events ?? {})) {
    const event = binding.events[name] ?? name
    handlers[toHandlerKey(event)] = payload => {
      if (disabledRef.current) return
      const decoded = decodePayload(binding, name, payload)
      if (decoded.ok) bridge.proxy.emit(name, decoded.value)
    }
  }
  return handlers
}

function resolveEffectiveProps(
  extracted: ReturnType<typeof extractBlogAttrs>,
  binding: Binding,
  store: BlogStore,
  state: Readonly<Record<string, Json>>,
  instanceKey: string
): Record<string, Json> {
  const effectiveProps: Record<string, Json> = extracted.bind
    ? store.alignProps(extracted.bind, binding.contract.name, extracted.props)
    : { ...extracted.props }
  const modelProp = binding.contract.model?.prop
  if (!modelProp) return effectiveProps
  if (extracted.bind && Object.hasOwn(state, extracted.bind)) {
    effectiveProps[modelProp] = state[extracted.bind]
  } else if (!extracted.bind) {
    const localVal = store.getLocalValue(instanceKey)
    if (localVal !== undefined) effectiveProps[modelProp] = localVal
  }
  return effectiveProps
}

function resolveFallbackText(binding: Binding, props: Record<string, Json>, name: string): string {
  if (typeof binding.fallback === 'function') return binding.fallback(props, '')
  if (typeof binding.fallback === 'string') return binding.fallback
  return name
}

function useBlogInstanceMount(
  store: BlogStore,
  instanceKey: string,
  name: string,
  extracted: ReturnType<typeof extractBlogAttrs>,
  bridge: BlogInstanceBridge
) {
  const latest = useRef(extracted)
  latest.current = extracted
  useLayoutEffect(() => {
    const cur = latest.current
    const ctx = store.mount({ key: instanceKey, name, id: cur.id, bind: cur.bind, action: cur.action, args: cur.args, props: cur.props })
    bridge.attach(ctx)
    return () => {
      bridge.detach()
    }
  }, [store, instanceKey, name, bridge])
  useLayoutEffect(() => {
    store.update(instanceKey, { id: extracted.id, bind: extracted.bind, action: extracted.action, args: extracted.args, props: extracted.props })
  })
}

function createWrappedMDXComponent(name: string, options: MDXBlogOptions): ComponentType<BlogComponentProps> {
  function MDXBlogComponent(rawProps: BlogComponentProps) {
    const { children, ...rest } = rawProps
    const inheritedStore = useContext(blogStoreContext)
    const localRef = useRef<{ store: BlogStore; library: LibraryStore } | null>(null)
    if (!inheritedStore && !localRef.current) {
      const store = createBlogStore(options)
      localRef.current = { store, library: new LibraryStore(store, options.ui) }
    }
    const store = inheritedStore ?? localRef.current!.store
    const binding = store.binding(name)
    const extracted = extractBlogAttrs(rest, binding.contract)
    const instanceKey = useId()
    const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
    const bridgeRef = useRef<BlogInstanceBridge | null>(null)
    if (!bridgeRef.current) bridgeRef.current = new BlogInstanceBridge()
    const bridge = bridgeRef.current
    useBlogInstanceMount(store, instanceKey, name, extracted, bridge)
    useEffect(() => () => {
      localRef.current?.store.dispose()
    }, [])

    const effectiveProps = resolveEffectiveProps(extracted, binding, store, snapshot.state, instanceKey)
    const actionDisabled = Boolean(extracted.action && !store.canDispatch(extracted.action, extracted.args))
    const disabledRef = useRef(actionDisabled)
    disabledRef.current = actionDisabled
    const handlers = useMemo(() => buildBlogHandlers(binding, bridge, disabledRef), [binding, bridge])

    if (binding.builtinLayout) return renderLayout(binding.builtinLayout, { props: effectiveProps }, children, extracted.extra)
    if (binding.component === null) return h('span', { 'aria-disabled': 'true' }, resolveFallbackText(binding, effectiveProps, name))
    const targetProps = { ...encodeTargetProps(binding, effectiveProps, extracted.extra, actionDisabled), ...handlers }
    const view = binding.component as ElementType
    const rendered = binding.contract.content === 'none' ? h(view, targetProps) : h(view, targetProps, children)
    const wrapped = h(InstanceContextProvider, { value: bridge.proxy }, rendered)
    return inheritedStore ? wrapped : h(ComponentsProvider, { store: localRef.current!.library }, wrapped)
  }
  MDXBlogComponent.displayName = 'MDX' + name
  return MDXBlogComponent
}

export function createMDXBlog(options: MDXBlogOptions = {}): MDXBlog {
  const probe = createBlogStore(options)
  const componentMap: Record<string, ComponentType<BlogComponentProps>> = Object.create(null)
  for (const [name, binding] of probe.entries()) {
    componentMap[name] = binding.builtinLayout
      ? blogLayouts[binding.builtinLayout]
      : createWrappedMDXComponent(name, options)
  }
  Object.assign(componentMap, collectMDXMarkdownComponents(el => probe.markdown(el)))
  probe.dispose()

  function Provider({ initialState, documentId, children }: BlogProviderProps) {
    const holderRef = useRef<{ store: BlogStore; library: LibraryStore } | null>(null)
    if (!holderRef.current) {
      const store = createBlogStore({
        ...options,
        initialState: initialState ?? options.initialState,
        documentId: documentId ?? options.documentId
      })
      holderRef.current = { store, library: new LibraryStore(store, options.ui) }
    }
    const { store, library } = holderRef.current
    useEffect(() => () => {
      store.dispose()
    }, [store])

    return h(
      blogStoreContext.Provider,
      { value: store },
      h(ComponentsProvider, { store: library }, children)
    )
  }
  Provider.displayName = 'IntelligentMDBlogProvider'

  function useBlogStore(): BlogStore | null {
    return useContext(blogStoreContext)
  }

  function useBlogState(key: string): Json | undefined {
    const store = useContext(blogStoreContext)
    const snapshot = useSyncExternalStore(
      cb => (store ? store.subscribe(cb) : () => {}),
      () => (store ? store.getSnapshot() : null),
      () => (store ? store.getSnapshot() : null)
    )
    return snapshot?.state[key]
  }

  return {
    Provider,
    components: Object.freeze(componentMap),
    useBlogStore,
    useBlogState
  }
}
