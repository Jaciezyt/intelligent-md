import {
  computed,
  defineComponent,
  h,
  inject,
  nextTick,
  onBeforeUnmount,
  onBeforeUpdate,
  onErrorCaptured,
  onMounted,
  onUpdated,
  provide,
  ref,
  toHandlerKey,
  type Component,
  type ComputedRef,
  type InjectionKey,
  type PropType
} from 'vue'
import type { Binding, InstanceContext, NodeInfo, Session } from '@intelligent-md/runtime'
import { formatMessage, type RendererMessages } from './messages.ts'

const contextKey: InjectionKey<InstanceContext> = Symbol('intelligent-md:instance')
const streamingKey: InjectionKey<ComputedRef<boolean>> = Symbol('intelligent-md:streaming')
const staticFalse = computed(() => false)

export function provideInstanceContext(ctx: InstanceContext) {
  provide(contextKey, ctx)
  provide(streamingKey, staticFalse)
}

export function useInstanceContext(): InstanceContext {
  const ctx = inject(contextKey)
  if (!ctx) throw new Error('Missing IntelligentMarkdown instance')
  return ctx
}

export function useStreaming(): ComputedRef<boolean> {
  return inject(streamingKey, staticFalse)
}

const controlProps = {
  session: { type: Object as PropType<Session>, required: true },
  info: { type: Object as PropType<NodeInfo>, required: true },
  binding: { type: Object as PropType<Binding>, required: true },
  messages: Object as PropType<RendererMessages>
} as const

function resolveControlFallback(binding: Binding, info: NodeInfo, messages?: RendererMessages): string {
  if (typeof binding.fallback === 'string') return binding.fallback
  if (typeof binding.fallback === 'function') {
    try {
      const text = binding.fallback(info.props, '')
      if (typeof text === 'string' && text) return text
    } catch { /* Fall back to default message. */ }
  }
  return formatMessage(
    messages?.controlUnavailable,
    binding.contract.name,
    'This control is temporarily unavailable.'
  )
}

// A version or retry gets new listeners. A captured old callback cannot acquire a new context.
const Attempt = defineComponent({
  name: 'IntelligentControlAttempt',
  props: controlProps,
  emits: ['retry'],
  setup(props, { slots, emit }) {
    const { binding, info } = props
    const ctx = props.session.connect(info.key, info.version)
    provide(contextKey, ctx)
    provide(streamingKey, computed(() => Boolean(props.info.streaming)))
    let active = true
    ctx.onDispose(() => {
      active = false
    })
    onBeforeUnmount(ctx.dispose)
    const failed = ref(false)
    function fail(code: 'INVALID_CONVERSION' | 'RENDER_FAILED', field?: string) {
      if (!active) return
      failed.value = true
      ctx.report(code, field)
      ctx.dispose()
    }
    onErrorCaptured(() => {
      fail('RENDER_FAILED')
      return false
    })
    onMounted(() => {
      if (!active) return
      ctx.resolve('RENDER_FAILED')
      for (const name of Object.keys(binding.encode)) ctx.resolve('INVALID_CONVERSION', 'encode:' + name)
    })

    const handlers: Record<string, (payload?: unknown) => void> = {}
    for (const name of Object.keys(binding.contract.events ?? {})) {
      const event = binding.events[name] ?? name
      handlers[toHandlerKey(event)] = payload => {
        if (!active || props.info.disabled) return
        const field = 'decode:' + name
        const decoder = binding.decode[name]
        let value: unknown
        try {
          const shape = binding.contract.events?.[name]
          const emptyObject = shape?.type === 'object' && Object.keys(shape.fields).length === 0
          // A library click is an intent, not a serializable browser event.
          if (decoder) value = decoder(payload)
          else value = emptyObject ? {} : payload
        } catch {
          ctx.report('INVALID_CONVERSION', field)
          return
        }
        if (ctx.emit(name, value)) ctx.resolve('INVALID_CONVERSION', field)
      }
    }
    const fallback = () => binding.contract.layout ? slots.default?.() ?? [] : h('div', { class: 'imd-fallback' }, [
      h('span', { role: 'status' }, resolveControlFallback(binding, props.info, props.messages)),
      h('button', { type: 'button', onClick: () => emit('retry') }, props.messages?.retry || 'Retry')
    ])
    return () => {
      if (failed.value) return fallback()
      const attrs: Record<string, unknown> = {}
      for (const [name, value] of Object.entries(props.info.props)) {
        const target = binding.props[name] ?? name
        const encoder = binding.encode[name]
        try {
          attrs[target] = encoder ? encoder(value) : value
        } catch {
          fail('INVALID_CONVERSION', 'encode:' + name)
          return fallback()
        }
      }
      if (props.info.disabled) attrs.disabled = true
      const view = binding.component as Component | string
      if (binding.contract.content === 'none') return h(view, { ...attrs, ...handlers })
      return typeof view === 'string'
        ? h(view, { ...attrs, ...handlers }, slots.default?.())
        : h(view, { ...attrs, ...handlers }, { default: slots.default })
    }
  }
})

// Keep the shell stable, including when the library changes. Focus is a property
// of this view, never of the session or the whole document revision.
export const Control = defineComponent({
  name: 'IntelligentControl',
  props: controlProps,
  setup(props, { slots }) {
    const root = ref<HTMLElement>()
    const attempt = ref(0)
    let previous = props.info.version
    let previousAttempt = attempt.value
    let restore = false
    onBeforeUpdate(() => {
      const el = root.value
      if ((previous !== props.info.version || previousAttempt !== attempt.value) && el) {
        restore = el.contains(el.ownerDocument.activeElement)
        previous = props.info.version
        previousAttempt = attempt.value
      }
    })
    onUpdated(() => {
      if (!restore) return
      restore = false
      void nextTick(() => {
        const el = root.value
        if (!el || el.ownerDocument.activeElement !== el.ownerDocument.body) return
        el.querySelector<HTMLElement>('[role="slider"],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),button:not(:disabled),a[href],[tabindex="0"]')
          ?.focus({ preventScroll: true })
      })
    })
    return () => h('div', {
      ref: root,
      'data-imd-component': props.binding.contract.name,
      'data-imd-key': props.info.key,
      'data-imd-streaming': props.info.streaming ? '' : undefined
    }, [
      h(Attempt, {
        session: props.session,
        info: props.info,
        binding: props.binding,
        messages: props.messages,
        key: props.info.version + ':' + attempt.value,
        onRetry: () => { attempt.value++ }
      }, slots)
    ])
  }
})
