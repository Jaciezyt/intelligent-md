import {
  defineComponent,
  h,
  inject,
  onBeforeUnmount,
  provide,
  shallowRef,
  toHandlerKey,
  type App,
  type Component,
  type InjectionKey,
  type Plugin,
  type PropType,
  type ShallowRef
} from 'vue'
import { kebab, type Json } from '@intelligent-md/core'
import {
  createBlogStore,
  extractBlogAttrs,
  layouts,
  type Binding,
  type BlogSnapshot,
  type BlogStore,
  type BlogStoreOptions,
  type LayoutName
} from '@intelligent-md/runtime'
import { provideStaticComponents, type UILibrary } from './components.ts'
import { provideInstanceContext } from './control.ts'
import { renderLayout } from './layout.ts'
import { collectMDCMarkdownComponents } from './markdown-elements.ts'

export type MDCBlogOptions = Omit<BlogStoreOptions, 'ui'> & {
  ui?: UILibrary
}

export type MDCBlog = {
  Provider: Component
  components: Readonly<Record<string, Component>>
  plugin: Plugin
}

type BlogContextValue = {
  store: BlogStore
  snapshot: ShallowRef<BlogSnapshot>
}

const blogStoreKey: InjectionKey<BlogContextValue> = Symbol('intelligent-md:blog-store')
let instanceSerial = 0

function createStandaloneLayout(name: LayoutName): Component {
  const schema = layouts[name].props
  const layoutContract = { name, content: layouts[name].content, props: schema }
  return defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => {
        const extracted = extractBlogAttrs(attrs as Record<string, unknown>, layoutContract)
        return renderLayout(name, { props: extracted.props }, slots.default?.() ?? [], extracted.extra)
      }
    }
  })
}

export const Stack = createStandaloneLayout('Stack')
export const Row = createStandaloneLayout('Row')
export const Grid = createStandaloneLayout('Grid')
export const Box = createStandaloneLayout('Box')
export const Spacer = createStandaloneLayout('Spacer')
export const Divider = createStandaloneLayout('Divider')

export const blogLayouts: Readonly<Record<LayoutName, Component>> = Object.freeze({
  Stack,
  Row,
  Grid,
  Box,
  Spacer,
  Divider
})

function encodeVueProps(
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

function decodeVuePayload(binding: Binding, name: string, payload: unknown): { ok: true; value: unknown } | { ok: false } {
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

function buildVueHandlers(
  binding: Binding,
  emit: (event: string, value: unknown) => boolean,
  isDisabled: () => boolean
): Record<string, (payload?: unknown) => void> {
  const handlers: Record<string, (payload?: unknown) => void> = {}
  for (const name of Object.keys(binding.contract.events ?? {})) {
    const event = binding.events[name] ?? name
    handlers[toHandlerKey(event)] = payload => {
      if (isDisabled()) return
      const decoded = decodeVuePayload(binding, name, payload)
      if (decoded.ok) emit(name, decoded.value)
    }
  }
  return handlers
}

function resolveVueEffectiveProps(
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

function resolveVueFallback(binding: Binding, props: Record<string, Json>, name: string): string {
  if (typeof binding.fallback === 'function') return binding.fallback(props, '')
  if (typeof binding.fallback === 'string') return binding.fallback
  return name
}

function createWrappedMDCComponent(name: string, options: MDCBlogOptions): Component {
  return defineComponent({
    name: 'MDC' + name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const inherited = inject(blogStoreKey, null)
      const localStore = inherited ? null : createBlogStore(options)
      const store = inherited ? inherited.store : localStore!
      const snapshot = inherited ? inherited.snapshot : shallowRef(store.getSnapshot())
      const stopSub = localStore?.subscribe(() => {
        snapshot.value = localStore.getSnapshot()
      })
      if (localStore) provideStaticComponents(localStore, options.ui)

      const binding = store.binding(name)
      const { contract } = binding
      const instanceKey = `mdc:${++instanceSerial}:${name}`
      const initial = extractBlogAttrs(attrs as Record<string, unknown>, contract)
      const ctx = store.mount({ key: instanceKey, name, id: initial.id, bind: initial.bind, action: initial.action, args: initial.args, props: initial.props })
      provideInstanceContext(ctx)

      let disabled = false
      const handlers = buildVueHandlers(binding, ctx.emit, () => disabled)
      onBeforeUnmount(() => {
        ctx.dispose()
        stopSub?.()
        localStore?.dispose()
      })

      return () => {
        const extracted = extractBlogAttrs(attrs as Record<string, unknown>, contract)
        store.update(instanceKey, { id: extracted.id, bind: extracted.bind, action: extracted.action, args: extracted.args, props: extracted.props })
        const effectiveProps = resolveVueEffectiveProps(extracted, binding, store, snapshot.value.state, instanceKey)
        disabled = Boolean(extracted.action && !store.canDispatch(extracted.action, extracted.args))
        if (binding.builtinLayout) return renderLayout(binding.builtinLayout, { props: effectiveProps }, slots.default?.() ?? [], extracted.extra)
        if (binding.component === null) return h('span', { 'aria-disabled': 'true' }, resolveVueFallback(binding, effectiveProps, name))
        const targetProps = { ...encodeVueProps(binding, effectiveProps, extracted.extra, disabled), ...handlers }
        const view = binding.component as Component | string
        if (contract.content === 'none') return h(view, targetProps)
        return typeof view === 'string'
          ? h(view, targetProps, slots.default?.())
          : h(view, targetProps, { default: slots.default })
      }
    }
  })
}

export function createMDCBlog(options: MDCBlogOptions = {}): MDCBlog {
  const probe = createBlogStore(options)
  const componentMap: Record<string, Component> = Object.create(null)
  for (const [name, binding] of probe.entries()) {
    const view = binding.builtinLayout
      ? blogLayouts[binding.builtinLayout]
      : createWrappedMDCComponent(name, options)
    componentMap[name] = view
    componentMap[kebab(name)] = view
  }
  Object.assign(componentMap, collectMDCMarkdownComponents(el => probe.markdown(el)))
  probe.dispose()

  const Provider = defineComponent({
    name: 'IntelligentMDBlogProvider',
    props: {
      initialState: Object as PropType<Record<string, Json>>,
      documentId: String
    },
    setup(props, { slots }) {
      const store = createBlogStore({
        ...options,
        initialState: props.initialState ?? options.initialState,
        documentId: props.documentId ?? options.documentId
      })
      const snapshot = shallowRef(store.getSnapshot())
      const stop = store.subscribe(() => {
        snapshot.value = store.getSnapshot()
      })
      provide(blogStoreKey, { store, snapshot })
      provideStaticComponents(store, options.ui)
      onBeforeUnmount(() => {
        stop()
        store.dispose()
      })
      return () => slots.default?.()
    }
  })

  const components = Object.freeze(componentMap)
  const plugin: Plugin = {
    install(app: App) {
      app.component('IntelligentMDBlogProvider', Provider)
      app.component('intelligent-md-blog-provider', Provider)
      for (const [name, view] of Object.entries(components)) {
        // Avoid registering single-word lowercase names that collide with native HTML tags (e.g. `button`, `map`).
        if (/^[A-Z]/.test(name) || name.includes('-')) app.component(name, view)
      }
    }
  }

  return { Provider, components, plugin }
}
