import {
  Component,
  createContext,
  createElement as h,
  createRef,
  Fragment,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ElementType,
  type ReactNode
} from 'react'
import type { Binding, InstanceContext, NodeInfo, Session } from '@intelligent-md/runtime'
import { toHandlerKey } from './events.ts'
import { formatMessage, type RendererMessages } from './messages.ts'

const FOCUSABLE = '[role="slider"],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),button:not(:disabled),a[href],[tabindex="0"]'

const instanceContext = createContext<InstanceContext | null>(null)
const streamingContext = createContext<boolean>(false)

export function InstanceContextProvider({ value, children }: { value: InstanceContext; children?: ReactNode }) {
  return h(instanceContext.Provider, { value }, children)
}

export function useInstanceContext(): InstanceContext {
  const ctx = useContext(instanceContext)
  if (!ctx) throw new Error('Missing IntelligentMarkdown instance')
  return ctx
}

export function useStreaming(): boolean {
  return useContext(streamingContext)
}

export type ControlProps = {
  session: Session
  info: NodeInfo
  binding: Binding
  messages?: RendererMessages
  children?: ReactNode
}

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

type EncodeResult =
  | { ok: true; attrs: Record<string, unknown> }
  | { ok: false; field: string }

function encodeProps(info: NodeInfo, binding: Binding): EncodeResult {
  const attrs: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(info.props)) {
    const target = binding.props[name] ?? name
    const encoder = binding.encode[name]
    try {
      attrs[target] = encoder ? encoder(value) : value
    } catch {
      return { ok: false, field: 'encode:' + name }
    }
  }
  if (info.disabled) attrs.disabled = true
  return { ok: true, attrs }
}

// Bridges React render/StrictMode lifecycles to runtime InstanceContext without
// mutating session state during render.
class InstanceBridge {
  real: InstanceContext | null = null
  active = false
  failed = false
  private pendingDisposers = new Set<() => void>()
  private session: Session
  private key: string
  private version: number
  readonly proxy: InstanceContext

  constructor(session: Session, key: string, version: number) {
    this.session = session
    this.key = key
    this.version = version
    this.proxy = {
      call: (service, input, opts) => {
        if (!this.real) return Promise.reject(new Error('SERVICE_DENIED'))
        return this.real.call(service, input, opts)
      },
      canCall: service => Boolean(this.real?.canCall(service)),
      handle: (name, run) => this.real ? this.real.handle(name, run) : () => {},
      emit: (event, payload) => Boolean(this.real?.emit(event, payload)),
      report: (code, field) => { this.real?.report(code, field) },
      resolve: (code, field) => { this.real?.resolve(code, field) },
      dispose: () => { this.real?.dispose() },
      onDispose: fn => {
        if (this.real) this.real.onDispose(fn)
        else if (!this.failed) this.pendingDisposers.add(fn)
      }
    }
  }

  connect() {
    if (this.failed || this.real) return
    const real = this.session.connect(this.key, this.version)
    this.real = real
    this.active = true
    real.onDispose(() => {
      if (this.real === real) this.active = false
    })
    for (const fn of this.pendingDisposers) real.onDispose(fn)
    this.pendingDisposers.clear()
  }

  disconnect() {
    const real = this.real
    this.real = null
    this.active = false
    this.pendingDisposers.clear()
    real?.dispose()
  }

  fail(code: 'INVALID_CONVERSION' | 'RENDER_FAILED', field?: string) {
    if (this.failed) return
    this.failed = true
    const real = this.real
    this.active = false
    if (real) {
      real.report(code, field)
      real.dispose()
    }
  }

  resolveSuccess(encodeKeys: readonly string[]) {
    if (!this.active || this.failed || !this.real) return
    this.real.resolve('RENDER_FAILED')
    for (const name of encodeKeys) this.real.resolve('INVALID_CONVERSION', 'encode:' + name)
  }
}

function ConnectGuard({ bridge }: { bridge: InstanceBridge }) {
  useLayoutEffect(() => {
    bridge.connect()
    return () => {
      bridge.disconnect()
    }
  }, [bridge])
  return null
}

type ErrorBoundaryProps = {
  fallback: () => ReactNode
  onError: () => void
  children?: ReactNode
}

type ErrorBoundaryState = {
  failed: boolean
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? this.props.fallback() : this.props.children
  }
}

function buildHandlers(
  binding: Binding,
  bridge: InstanceBridge,
  infoRef: { current: NodeInfo }
): Record<string, (payload?: unknown) => void> {
  const handlers: Record<string, (payload?: unknown) => void> = {}
  for (const name of Object.keys(binding.contract.events ?? {})) {
    const event = binding.events[name] ?? name
    handlers[toHandlerKey(event)] = payload => {
      if (!bridge.active || infoRef.current.disabled) return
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
        bridge.proxy.report('INVALID_CONVERSION', field)
        return
      }
      if (bridge.proxy.emit(name, value)) bridge.proxy.resolve('INVALID_CONVERSION', field)
    }
  }
  return handlers
}

type AttemptProps = ControlProps & {
  onRetry: () => void
}

// A version or retry gets new listeners. A captured old callback cannot acquire a new context.
function Attempt({ session, info, binding, messages, children, onRetry }: AttemptProps) {
  const bridgeRef = useRef<InstanceBridge | null>(null)
  if (!bridgeRef.current) bridgeRef.current = new InstanceBridge(session, info.key, info.version)
  const bridge = bridgeRef.current
  const infoRef = useRef(info)
  infoRef.current = info
  const [encodeFailed, setEncodeFailed] = useState(false)

  const handlers = useMemo(() => buildHandlers(binding, bridge, infoRef), [binding, bridge])
  const encoded = encodeFailed || bridge.failed ? null : encodeProps(info, binding)
  const encodeErrorField = encoded && !encoded.ok ? encoded.field : undefined

  useLayoutEffect(() => {
    if (!encodeErrorField) return
    bridge.fail('INVALID_CONVERSION', encodeErrorField)
    setEncodeFailed(true)
  }, [bridge, encodeErrorField])

  useEffect(() => {
    if (encodeErrorField || encodeFailed) return
    bridge.resolveSuccess(Object.keys(binding.encode))
  }, [bridge, binding, encodeErrorField, encodeFailed])

  const fallback = () => binding.contract.layout
    ? children
    : h(
      'div',
      { className: 'imd-fallback' },
      h('span', { role: 'status' }, resolveControlFallback(binding, info, messages)),
      h('button', { type: 'button', onClick: onRetry }, messages?.retry || 'Retry')
    )

  let body: ReactNode = null
  if (encoded && encoded.ok) {
    const view = binding.component as ElementType
    const viewProps = { ...encoded.attrs, ...handlers }
    body = binding.contract.content === 'none' ? h(view, viewProps) : h(view, viewProps, children)
  }

  const content = encodeFailed || encodeErrorField
    ? h(Fragment, { key: 'fallback' }, fallback())
    : h(ErrorBoundary, { key: 'boundary', fallback, onError: () => bridge.fail('RENDER_FAILED') }, body)

  return h(
    instanceContext.Provider,
    { value: bridge.proxy },
    h(
      streamingContext.Provider,
      { value: Boolean(info.streaming) },
      h(ConnectGuard, { key: 'connect', bridge }),
      content
    )
  )
}

type ControlState = {
  attempt: number
}

// Keep the shell stable, including when the library changes. Focus is a property
// of this view, never of the session or the whole document revision.
export class Control extends Component<ControlProps, ControlState> {
  state: ControlState = { attempt: 0 }
  private rootRef = createRef<HTMLDivElement>()

  private handleRetry = () => {
    this.setState(prev => ({ attempt: prev.attempt + 1 }))
  }

  getSnapshotBeforeUpdate(prevProps: ControlProps, prevState: ControlState): boolean {
    if (prevProps.info.version !== this.props.info.version || prevState.attempt !== this.state.attempt) {
      const el = this.rootRef.current
      return Boolean(el && el.contains(el.ownerDocument.activeElement))
    }
    return false
  }

  componentDidUpdate(_prevProps: ControlProps, _prevState: ControlState, shouldRestore: boolean) {
    if (!shouldRestore) return
    const el = this.rootRef.current
    if (!el) return
    const active = el.ownerDocument.activeElement
    if (active !== null && active !== el.ownerDocument.body) return
    el.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
  }

  render() {
    const { session, info, binding, messages, children } = this.props
    return h(
      'div',
      {
        ref: this.rootRef,
        'data-imd-component': binding.contract.name,
        'data-imd-key': info.key,
        'data-imd-streaming': info.streaming ? '' : undefined
      },
      h(Attempt, {
        key: info.version + ':' + this.state.attempt,
        session,
        info,
        binding,
        messages,
        onRetry: this.handleRetry
      }, children)
    )
  }
}
