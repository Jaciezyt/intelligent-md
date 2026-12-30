import { createElement as h, useEffect, useRef, useState, type ComponentType } from 'react'
import { useComponents, useInstanceContext, type LocalComponentProps, type UIComponent, type UILibrary } from '@intelligent-md/react'
import { mapContract, mapFallback, placeInput, point, type Bounds, type Point, type MapProps } from './contract.ts'
import { createDrawingSync } from './drawing.ts'
import { createMapCanvas } from './react-canvas.ts'
import type { MapController, MapAdapter, MapFactory } from './adapter.ts'

export type { MapColor, MapDrawing, MapMarker, MapProps, MapRoute } from './contract.ts'
export { createMapCanvas, mapContract, mapFallback, placeInput, point }
export type { Bounds, MapAdapter, MapController, MapFactory, Point }

type InstanceContext = ReturnType<typeof useInstanceContext>

function isController(value: unknown): value is MapController {
  const api = value as Partial<MapController> | null
  return typeof api?.getZoom === 'function' && typeof api.setZoom === 'function'
    && typeof api.panTo === 'function' && typeof api.fitBounds === 'function' && typeof api.onZoomEnd === 'function'
}

function checkOverrides(overrides: UILibrary) {
  for (const [name, value] of Object.entries(overrides)) {
    if (!value || (typeof value === 'object' && 'component' in value && !value.component)) {
      throw new TypeError('Missing view component: ' + name)
    }
  }
}

function required(components: Readonly<Record<string, ComponentType<LocalComponentProps>>>, names: readonly string[]) {
  for (const name of names) {
    if (!components[name]) throw new TypeError('Missing view component: ' + name)
  }
  return components
}

function formatLocateError(code: string): string {
  if (code === 'PLACE_NOT_FOUND') return '未找到地点'
  if (code === 'SERVICE_TIMEOUT') return '定位超时'
  return '定位失败'
}

function formatMapMessage(failed: boolean, busy: boolean, status: string, place?: string): string {
  if (failed) return place ? place + ' 地图不可用' : '地图不可用'
  if (busy) return '定位中…'
  return status
}

type MapRuntime = {
  map?: MapController
  pending?: AbortController
  attempt: AbortController
  closed: boolean
  failed: boolean
  syncing: boolean
  expected: number
  props: MapProps
  resources: Array<() => void>
}

type MapSetters = {
  setStatus: (value: string) => void
  setRetry: (value: string) => void
  setFailed: (value: boolean) => void
  setBusy: (value: boolean) => void
  bumpGeneration: () => void
}

function bindMapActions(
  ctx: InstanceContext,
  instance: MapController,
  handlers: { cancel(): void; locate(place: string): Promise<void>; readZoom(target: MapController): void; setStatus(text: string): void }
): Array<() => void> {
  const stopZoom = instance.onZoomEnd(() => handlers.readZoom(instance))
  if (typeof stopZoom !== 'function') throw new TypeError('Invalid onZoomEnd unsubscribe')
  const stopBounds = ctx.handle('fitBounds', input => {
    const { southWest: sw, northEast: ne } = input as Bounds
    if (sw.lat >= ne.lat || sw.lng >= ne.lng) {
      handlers.setStatus('范围无效')
      throw new Error('INVALID_INPUT')
    }
    handlers.cancel()
    try {
      instance.fitBounds(input as Bounds)
      handlers.readZoom(instance)
    } catch (error) {
      handlers.setStatus('无法调整范围')
      throw error
    }
  })
  const stopFly = ctx.handle('flyTo', input => handlers.locate((input as { place: string }).place))
  return [stopZoom, stopBounds, stopFly]
}

function createMapActions(rt: MapRuntime, ctx: InstanceContext, ui: MapSetters) {
  function cancel() {
    rt.pending?.abort()
    rt.pending = undefined
    ui.setBusy(false)
    ui.setRetry('')
    ui.setStatus('')
  }
  function disconnect() {
    cancel()
    rt.map = undefined
    for (const stop of rt.resources.splice(0).reverse()) {
      try {
        stop()
      } catch { /* Continue releasing independent resources. */ }
    }
  }
  function release() {
    disconnect()
    rt.attempt.abort()
  }
  function unavailable() {
    if (rt.closed || rt.failed) return
    rt.failed = true
    ui.setFailed(true)
    release()
    ctx.report('RENDER_FAILED', 'map')
  }
  function syncZoom() {
    if (!rt.map || rt.syncing || rt.map.getZoom() === rt.expected) return
    rt.syncing = true
    try {
      rt.map.setZoom(rt.expected)
    } finally {
      rt.syncing = false
    }
  }
  function readZoom(instance: MapController) {
    if (rt.map !== instance || rt.syncing) return
    try {
      const value = instance.getZoom()
      if (value === rt.expected) return
      if (ctx.emit('zoomChange', value)) {
        rt.expected = value
        // If runtime snapped/clamped back to the existing prop zoom (e.g. peer max),
        // React won't re-run the zoom effect; resync after flush.
        queueMicrotask(() => {
          if (!rt.closed && rt.expected !== rt.props.zoom) {
            rt.expected = rt.props.zoom
            syncZoom()
          }
        })
      } else {
        syncZoom()
      }
    } catch {
      unavailable()
    }
  }
  return { cancel, disconnect, release, unavailable, syncZoom, readZoom }
}

function createLocator(rt: MapRuntime, ctx: InstanceContext, ui: MapSetters, cancel: () => void) {
  async function locate(value: string) {
    const place = value.trim()
    if (!place) {
      cancel()
      ui.setStatus('请输入地点')
      throw new Error('INVALID_INPUT')
    }
    if (!rt.map || rt.closed || !ctx.canCall('geocode')) return
    cancel()
    const task = rt.pending = new AbortController()
    ui.setBusy(true)
    try {
      const result = await ctx.call('geocode', { place }, { signal: task.signal, group: 'location', output: point })
      if (rt.pending !== task || !rt.map || !ctx.canCall('geocode')) return
      rt.map.panTo(result as Point)
      ui.setStatus(place)
    } catch (error) {
      if (rt.pending !== task) return
      const code = error instanceof Error ? error.message : ''
      if (code === 'CANCELLED') return
      ui.setStatus(formatLocateError(code))
      if (code !== 'PLACE_NOT_FOUND') ui.setRetry(place)
    } finally {
      if (rt.pending === task) {
        ui.setBusy(false)
        rt.pending = undefined
      }
    }
  }
  function initialLocation(place: string) {
    if (!place.trim()) ui.setStatus('请输入地点')
    else void locate(place)
  }
  return { locate, initialLocation }
}

function createMapController(rt: MapRuntime, ctx: InstanceContext, ui: MapSetters) {
  const actions = createMapActions(rt, ctx, ui)
  const syncDrawing = createDrawingSync()
  function draw() {
    if (rt.map) syncDrawing(rt.map, rt.props, actions.readZoom)
  }
  const { locate, initialLocation } = createLocator(rt, ctx, ui, actions.cancel)
  function ready(instance: unknown) {
    if (rt.closed || rt.failed || (rt.map && rt.map === instance)) return
    try {
      if (!isController(instance)) return actions.unavailable()
      if (rt.map) actions.disconnect()
      rt.map = instance
      actions.syncZoom()
      rt.resources.push(...bindMapActions(ctx, instance, {
        cancel: actions.cancel,
        locate,
        readZoom: actions.readZoom,
        setStatus: ui.setStatus
      }))
      draw()
      ctx.resolve('RENDER_FAILED', 'map')
      if (rt.props.place) initialLocation(rt.props.place)
    } catch {
      actions.unavailable()
    }
  }
  function restart() {
    if (rt.closed || !rt.failed) return
    rt.attempt = new AbortController()
    rt.failed = false
    ui.setFailed(false)
    ui.bumpGeneration()
  }
  return { ...actions, locate, initialLocation, ready, restart, draw }
}

function initMapRuntime(props: MapProps): MapRuntime {
  return { attempt: new AbortController(), closed: false, failed: false, syncing: false, expected: props.zoom, props, resources: [] }
}

function useMapLogic(props: MapProps, ctx: InstanceContext) {
  const { place, zoom } = props
  const [status, setStatus] = useState('')
  const [retry, setRetry] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [generation, setGeneration] = useState(0)
  const rtRef = useRef<MapRuntime | null>(null)
  if (!rtRef.current) rtRef.current = initMapRuntime(props)
  const rt = rtRef.current
  rt.props = props
  const ctrlRef = useRef<ReturnType<typeof createMapController> | null>(null)
  if (!ctrlRef.current) {
    ctrlRef.current = createMapController(rt, ctx, { setStatus, setRetry, setFailed, setBusy, bumpGeneration: () => setGeneration(g => g + 1) })
  }
  const ctrl = ctrlRef.current

  useEffect(() => {
    rt.closed = false
    if (rt.attempt.signal.aborted) {
      rt.attempt = new AbortController()
      setGeneration(g => g + 1)
    }
    ctx.onDispose(() => {
      rt.closed = true
      ctrl.release()
    })
  }, [ctx, ctrl, rt])

  useEffect(() => {
    rt.expected = zoom
    try {
      ctrl.syncZoom()
      ctrl.draw()
    } catch {
      ctrl.unavailable()
    }
  }, [zoom, props.markers, props.routes, ctrl, rt])

  const prevPlace = useRef<{ ready: boolean; value: string | undefined }>({ ready: false, value: place })
  useEffect(() => {
    if (!prevPlace.current.ready) {
      prevPlace.current = { ready: true, value: place }
      return
    }
    const previous = prevPlace.current.value
    prevPlace.current.value = place
    if (previous === place) return
    ctrl.cancel()
    if (!place || !rt.map) return
    if (previous === undefined) {
      const trimmed = place.trim()
      if (trimmed) setRetry(trimmed)
      else setStatus('请输入地点')
    } else ctrl.initialLocation(place)
  }, [place, ctrl, rt])

  return { status, retry, failed, busy, generation, signal: rt.attempt.signal, ctrl }
}

const names = ['MapCanvas', 'Button', 'Text'] as const

export function mapView(parts: Partial<Record<typeof names[number], UIComponent>> = {}) {
  checkOverrides(parts)
  function MapView(props: MapProps) {
    const { place, zoom } = props
    const controls = useComponents(parts)
    const logic = useMapLogic(props, useInstanceContext())
    const { MapCanvas, Button, Text } = required(controls, names)
    const { signal, ctrl } = logic
    const message = formatMapMessage(logic.failed, logic.busy, logic.status, place)
    return h(
      'div',
      { className: 'imd-map', 'aria-busy': logic.busy },
      h(MapCanvas, {
        key: logic.generation,
        zoom,
        signal,
        onReady(value: unknown) {
          if (!signal.aborted) ctrl.ready(value)
        },
        onFailure() {
          if (!signal.aborted) ctrl.unavailable()
        }
      }),
      h(Text, { role: 'status' }, message),
      logic.failed && h(Button, { onPress: ctrl.restart }, '重试地图'),
      logic.retry && h(Button, { onPress: () => void ctrl.locate(logic.retry) }, '重试定位')
    )
  }
  return { ...mapContract, fallback: mapFallback, component: MapView }
}

export function createMapView(create: MapFactory) {
  return mapView({
    MapCanvas: createMapCanvas(create),
    Text: 'span',
    Button: { component: 'button', events: { press: 'click' } }
  }).component
}
