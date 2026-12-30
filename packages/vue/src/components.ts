import {
  computed,
  defineComponent,
  h,
  inject,
  onBeforeUnmount,
  provide,
  toHandlerKey,
  type Component,
  type InjectionKey,
  type ShallowRef,
  type Slots
} from 'vue'
import type { Binding, LayoutName, Registration, Session, Snapshot } from '@intelligent-md/runtime'
import type { ComponentContract, Json } from '@intelligent-md/core'
import { renderLayout } from './layout.ts'

export type ComponentSourceHost = {
  readonly contracts: readonly ComponentContract[]
  readonly ui?: Readonly<Record<string, unknown>>
  binding(name: string): Binding
}

export type UIComponent = Component | string | Registration
export type UILibrary = Readonly<Record<string, UIComponent>>
type Components = Readonly<Record<string, Component>>
type Source = UIComponent | Binding
const libraryKey: InjectionKey<() => Components> = Symbol('intelligent-md:components')

function registration(source: Source): Registration {
  return source && typeof source === 'object' && Object.hasOwn(source, 'component')
    ? source as Registration : { component: source }
}

function renderLocalLayout(layout: LayoutName, spec: Registration, attrs: Record<string, unknown>, slots: Slots) {
  const props: Record<string, Json> = {}
  const extra: Record<string, unknown> = {}
  const declared = spec.contract!.props
  for (const [key, field] of Object.entries(declared)) {
    props[key] = (attrs[key] ?? field.default) as Json
  }
  for (const [key, value] of Object.entries(attrs)) {
    if (!Object.hasOwn(declared, key) && value !== undefined) extra[key] = value
  }
  return renderLayout(layout, { props }, slots.default?.() ?? [], extra)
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

function assignLocalAttr(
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

function mapLocalAttrs(spec: Registration, attrs: Record<string, unknown>, isCurrent: () => boolean) {
  const target: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) assignLocalAttr(target, spec, key, value, isCurrent)
  }
  return target
}

// Keep a stable component for <script setup> destructuring. Only the underlying
// control changes when the host replaces a binding.
function control(name: string, read: () => Source) {
  return defineComponent({
    name: 'Local' + name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const current = computed(read)
      let active = true
      onBeforeUnmount(() => {
        active = false
      })
      return () => {
        const source = current.value
        const spec = registration(source)
        const view = spec.component as Component | string
        if (!view) throw new TypeError('Missing UI component: ' + name)
        const layout = (source as Binding).builtinLayout
        if (layout) return renderLocalLayout(layout, spec, attrs, slots)
        const target = mapLocalAttrs(spec, attrs, () => active && read() === source)
        return typeof view === 'string' ? h(view, target, slots.default?.()) : h(view, target, slots)
      }
    }
  })
}

// Private controls live on the renderer, outside the document and prompt.
export function provideComponents(host: { session: Session; ui?: UILibrary }, frame: ShallowRef<Snapshot>) {
  const controls = computed(() => {
    const names = new Set([
      ...host.session.contracts.map(c => c.name),
      ...Object.keys(host.session.ui ?? {}),
      ...Object.keys(host.ui ?? {})
    ])
    const result: Record<string, Component> = Object.create(null)
    for (const name of names) {
      result[name] = control(name, () => {
        const ui = host.ui
        if (ui && Object.hasOwn(ui, name)) return ui[name]
        const presetUI = host.session.ui
        if (presetUI && Object.hasOwn(presetUI, name)) return presetUI[name] as UIComponent
        // Track replacements without re-rendering controls whose bindings are unchanged.
        void frame.value
        const session = host.session
        return session.contracts.some(c => c.name === name) ? session.binding(name) : { component: null }
      })
    }
    return Object.freeze(result)
  })
  provide(libraryKey, () => controls.value)
}

export function provideStaticComponents(host: ComponentSourceHost, ui?: UILibrary) {
  const names = new Set([
    ...host.contracts.map(c => c.name),
    ...Object.keys(host.ui ?? {}),
    ...Object.keys(ui ?? {})
  ])
  const result: Record<string, Component> = Object.create(null)
  for (const name of names) {
    result[name] = control(name, () => {
      if (ui && Object.hasOwn(ui, name)) return ui[name]
      if (host.ui && Object.hasOwn(host.ui, name)) return host.ui[name] as UIComponent
      return host.contracts.some(c => c.name === name) ? host.binding(name) : { component: null }
    })
  }
  const frozen = Object.freeze(result)
  provide(libraryKey, () => frozen)
}

// A local override can reuse a document registration, including its conversions.
// It never creates a document instance or adds actions or service permissions.
export function useComponents(overrides?: UILibrary): Components {
  const lookup = inject(libraryKey, null)
  if (!overrides || !Object.keys(overrides).length) {
    if (!lookup) throw new Error('Missing IntelligentMarkdown component library')
    return lookup()
  }
  const result: Record<string, Component> = Object.assign(Object.create(null), lookup?.())
  for (const [name, value] of Object.entries(overrides)) result[name] = control(name, () => value)
  return Object.freeze(result)
}
