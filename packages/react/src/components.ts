import {
  createContext,
  createElement as h,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type ElementType,
  type ReactNode
} from 'react'
import type { Binding, LayoutName, Registration } from '@intelligent-md/runtime'
import type { ComponentContract, Json } from '@intelligent-md/core'
import { toHandlerKey } from './events.ts'
import { renderLayout } from './layout.ts'

export type ComponentSourceHost = {
  readonly contracts: readonly ComponentContract[]
  readonly ui?: Readonly<Record<string, unknown>>
  binding(name: string): Binding
}

export type UIComponent = ElementType | Registration
export type UILibrary = Readonly<Record<string, UIComponent>>
export type LocalComponentProps = Record<string, unknown> & { children?: ReactNode }
type LocalComponent = ComponentType<LocalComponentProps>
type Components = Readonly<Record<string, LocalComponent>>
type Source = UIComponent | Binding

type OverrideEntry = {
  source: Source
  component: LocalComponent
}

function registration(source: Source): Registration {
  return source && typeof source === 'object' && Object.hasOwn(source, 'component')
    ? source as Registration
    : { component: source }
}

function renderLocalLayout(layout: LayoutName, spec: Registration, rawProps: LocalComponentProps) {
  const { children, ...attrs } = rawProps
  const props: Record<string, Json> = {}
  const extra: Record<string, unknown> = {}
  const declared = spec.contract!.props
  for (const [key, field] of Object.entries(declared)) {
    props[key] = (attrs[key] ?? field.default) as Json
  }
  for (const [key, value] of Object.entries(attrs)) {
    if (!Object.hasOwn(declared, key) && value !== undefined) extra[key] = value
  }
  return renderLayout(layout, { props }, children, extra)
}

function wrapEventHandler(
  spec: Registration,
  event: string,
  listener: (...args: unknown[]) => unknown,
  isCurrent: () => boolean
) {
  const decode = spec.decode?.[event]
  return (...args: unknown[]) => {
    if (!isCurrent()) return
    if (!decode) return listener(...args)
    let decoded: unknown
    try {
      decoded = decode(args[0])
    } catch {
      return
    }
    return listener(decoded)
  }
}

function assignLocalProp(
  target: Record<string, unknown>,
  spec: Registration,
  key: string,
  value: unknown,
  isCurrent: () => boolean
) {
  const model = spec.contract?.model
  if (/^on[A-Z]/.test(key) && typeof value === 'function') {
    const event = model && key === 'onUpdate:modelValue' ? model.event : key[2].toLowerCase() + key.slice(3)
    target[toHandlerKey(spec.events?.[event] ?? event)] = wrapEventHandler(
      spec,
      event,
      value as (...args: unknown[]) => unknown,
      isCurrent
    )
    return
  }
  const prop = model && key === 'modelValue' ? model.prop : key
  const encode = spec.encode?.[prop]
  target[spec.props?.[prop] ?? prop] = encode ? encode(value) : value
}

function mapLocalProps(spec: Registration, attrs: Record<string, unknown>, isCurrent: () => boolean) {
  const target: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) assignLocalProp(target, spec, key, value, isCurrent)
  }
  return target
}

function renderSource(name: string, source: Source, rawProps: LocalComponentProps, isCurrent: () => boolean) {
  const spec = registration(source)
  const view = spec.component as ElementType | null | undefined
  if (!view) throw new TypeError('Missing UI component: ' + name)
  const layout = (source as Binding).builtinLayout
  if (layout) return renderLocalLayout(layout, spec, rawProps)
  const { children, ...attrs } = rawProps
  const target = mapLocalProps(spec, attrs, isCurrent)
  return children === undefined ? h(view, target) : h(view, target, children)
}

function createBoundWrapper(store: LibraryStore, name: string): LocalComponent {
  const Wrapped: LocalComponent = rawProps => {
    const source = useSyncExternalStore(
      store.subscribe,
      () => store.read(name),
      () => store.read(name)
    )
    const activeRef = useRef(true)
    useEffect(() => {
      activeRef.current = true
      return () => {
        activeRef.current = false
      }
    }, [])
    return renderSource(name, source, rawProps, () => activeRef.current && store.read(name) === source)
  }
  Wrapped.displayName = 'Local' + name
  return Wrapped
}

export class LibraryStore {
  session: ComponentSourceHost
  ui?: UILibrary
  private listeners = new Set<() => void>()
  private wrappers = new Map<string, LocalComponent>()
  private cachedSignature = ''
  private cachedLibrary: Components = Object.freeze(Object.create(null))

  constructor(session: ComponentSourceHost, ui?: UILibrary) {
    this.session = session
    this.ui = ui
  }

  setHost(session: ComponentSourceHost, ui?: UILibrary) {
    this.session = session
    this.ui = ui
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  notify() {
    for (const listener of [...this.listeners]) listener()
  }

  read(name: string): Source {
    const ui = this.ui
    if (ui && Object.hasOwn(ui, name)) return ui[name]
    const session = this.session
    const presetUI = session.ui
    if (presetUI && Object.hasOwn(presetUI, name)) return presetUI[name] as UIComponent
    return session.contracts.some(c => c.name === name) ? session.binding(name) : { component: null }
  }

  private wrap(name: string): LocalComponent {
    const existing = this.wrappers.get(name)
    if (existing) return existing
    const wrapped = createBoundWrapper(this, name)
    this.wrappers.set(name, wrapped)
    return wrapped
  }

  getLibrary(): Components {
    const names = new Set([
      ...this.session.contracts.map(c => c.name),
      ...Object.keys(this.session.ui ?? {}),
      ...Object.keys(this.ui ?? {})
    ])
    const signature = [...names].join('\0')
    if (signature === this.cachedSignature) return this.cachedLibrary
    const result: Record<string, LocalComponent> = Object.create(null)
    for (const name of names) result[name] = this.wrap(name)
    this.cachedSignature = signature
    this.cachedLibrary = Object.freeze(result)
    return this.cachedLibrary
  }
}

function createOverrideWrapper(name: string, entry: OverrideEntry): LocalComponent {
  const Override: LocalComponent = rawProps => {
    const activeRef = useRef(true)
    useEffect(() => {
      activeRef.current = true
      return () => {
        activeRef.current = false
      }
    }, [])
    const source = entry.source
    return renderSource(name, source, rawProps, () => activeRef.current && entry.source === source)
  }
  Override.displayName = 'Local' + name
  return Override
}

const libraryContext = createContext<LibraryStore | null>(null)

export function ComponentsProvider({ store, children }: { store: LibraryStore; children?: ReactNode }) {
  return h(libraryContext.Provider, { value: store }, children)
}

// A local override can reuse a document registration, including its conversions.
// It never creates a document instance or adds actions or service permissions.
export function useComponents(overrides?: UILibrary): Components {
  const store = useContext(libraryContext)
  const overrideCache = useRef<Map<string, OverrideEntry> | null>(null)
  if (!overrides || !Object.keys(overrides).length) {
    if (!store) throw new Error('Missing IntelligentMarkdown component library')
    return store.getLibrary()
  }
  if (!overrideCache.current) overrideCache.current = new Map()
  const cache = overrideCache.current
  const result: Record<string, LocalComponent> = Object.assign(Object.create(null), store?.getLibrary())
  for (const [name, value] of Object.entries(overrides)) {
    let entry = cache.get(name)
    if (!entry) {
      entry = { source: value, component: null as unknown as LocalComponent }
      entry.component = createOverrideWrapper(name, entry)
      cache.set(name, entry)
    } else {
      entry.source = value
    }
    result[name] = entry.component
  }
  return Object.freeze(result)
}
