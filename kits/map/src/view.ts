import { defineComponent, h, nextTick, ref, watch, type Component, type PropType, type Ref } from 'vue'
import { useComponents, useInstanceContext, type UIComponent, type UILibrary } from '@intelligent-md/vue'
import { mapContract, mapFallback, point, type Point, type Bounds, type MapProps, type MapDrawing } from './contract.ts'
import { createDrawingSync } from './drawing.ts'
import type { MapController } from './adapter.ts'

export type { MapController } from './adapter.ts'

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

function required(components: Readonly<Record<string, Component>>, names: readonly string[]) {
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

function bindMapActions(
  ctx: InstanceContext,
  instance: MapController,
  handlers: {
    cancel(): void
    locate(place: string): Promise<void>
    readZoom(target: MapController): void
    setStatus(text: string): void
  }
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

type MapSessionState = {
  status: Ref<string>
  retry: Ref<string>
  failed: Ref<boolean>
  busy: Ref<boolean>
  generation: Ref<number>
  map?: MapController
  pending?: AbortController
  attempt: AbortController
  closed: boolean
  syncing: boolean
  expected: number
  resources: Array<() => void>
}

function createMapActions(state: MapSessionState, props: { zoom: number }, ctx: InstanceContext) {
  function cancel() {
    state.pending?.abort()
    state.pending = undefined
    state.busy.value = false
    state.retry.value = state.status.value = ''
  }
  function disconnect() {
    cancel()
    state.map = undefined
    for (const stop of state.resources.splice(0).reverse()) {
      try {
        stop()
      } catch { /* Continue releasing independent resources. */ }
    }
  }
  function release() {
    disconnect()
    state.attempt.abort()
  }
  function unavailable() {
    if (state.closed || state.failed.value) return
    state.failed.value = true
    release()
    ctx.report('RENDER_FAILED', 'map')
  }
  function syncZoom() {
    if (!state.map || state.syncing || state.map.getZoom() === state.expected) return
    state.syncing = true
    try {
      state.map.setZoom(state.expected)
    } finally {
      state.syncing = false
    }
  }
  function readZoom(instance: MapController) {
    if (state.map !== instance || state.syncing) return
    try {
      const value = instance.getZoom()
      if (value === state.expected) return
      if (ctx.emit('zoomChange', value)) {
        state.expected = value
        void nextTick(() => {
          if (!state.closed && state.expected !== props.zoom) {
            state.expected = props.zoom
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

function createLocator(state: MapSessionState, ctx: InstanceContext, cancel: () => void) {
  async function locate(value: string) {
    const place = value.trim()
    if (!place) {
      cancel()
      state.status.value = '请输入地点'
      throw new Error('INVALID_INPUT')
    }
    if (!state.map || state.closed || !ctx.canCall('geocode')) return
    cancel()
    const task = state.pending = new AbortController()
    state.busy.value = true
    try {
      const result = await ctx.call('geocode', { place }, { signal: task.signal, group: 'location', output: point })
      if (state.pending !== task || !state.map || !ctx.canCall('geocode')) return
      state.map.panTo(result as Point)
      state.status.value = place
    } catch (error) {
      if (state.pending !== task) return
      const code = error instanceof Error ? error.message : ''
      if (code === 'CANCELLED') return
      state.status.value = formatLocateError(code)
      if (code !== 'PLACE_NOT_FOUND') state.retry.value = place
    } finally {
      if (state.pending === task) {
        state.busy.value = false
        state.pending = undefined
      }
    }
  }
  function initialLocation(place: string) {
    if (!place.trim()) state.status.value = '请输入地点'
    else void locate(place)
  }
  return { locate, initialLocation }
}

function createMapLogic(props: MapProps, ctx: InstanceContext) {
  const state: MapSessionState = {
    status: ref(''),
    retry: ref(''),
    failed: ref(false),
    busy: ref(false),
    generation: ref(0),
    attempt: new AbortController(),
    closed: false,
    syncing: false,
    expected: props.zoom,
    resources: []
  }
  const actions = createMapActions(state, props, ctx)
  const syncDrawing = createDrawingSync()
  const { locate, initialLocation } = createLocator(state, ctx, actions.cancel)

  function ready(instance: unknown) {
    if (state.closed || state.failed.value || (state.map && state.map === instance)) return
    try {
      if (!isController(instance)) return actions.unavailable()
      if (state.map) actions.disconnect()
      state.map = instance
      actions.syncZoom()
      state.resources.push(...bindMapActions(ctx, instance, {
        cancel: actions.cancel,
        locate,
        readZoom: actions.readZoom,
        setStatus(text) {
          state.status.value = text
        }
      }))
      syncDrawing(instance, props, actions.readZoom)
      ctx.resolve('RENDER_FAILED', 'map')
      if (props.place) initialLocation(props.place)
    } catch {
      actions.unavailable()
    }
  }
  function restart() {
    if (state.closed || !state.failed.value) return
    state.attempt = new AbortController()
    state.failed.value = false
    state.generation.value++
  }

  ctx.onDispose(() => {
    state.closed = true
    actions.release()
  })
  watch([() => props.zoom, () => props.markers, () => props.routes], ([zoom]) => {
    state.expected = zoom
    try {
      actions.syncZoom()
      if (state.map) syncDrawing(state.map, props, actions.readZoom)
    } catch {
      actions.unavailable()
    }
  })
  watch(() => props.place, (place, previous) => {
    actions.cancel()
    if (!place || !state.map) return
    if (previous === undefined) {
      const trimmed = place.trim()
      if (trimmed) state.retry.value = trimmed
      else state.status.value = '请输入地点'
    } else initialLocation(place)
  })

  return {
    status: state.status,
    retry: state.retry,
    failed: state.failed,
    busy: state.busy,
    generation: state.generation,
    signal: () => state.attempt.signal,
    ready,
    unavailable: actions.unavailable,
    restart,
    locate
  }
}

const names = ['MapCanvas', 'Button', 'Text'] as const
export function mapView(parts: Partial<Record<typeof names[number], UIComponent>> = {}) {
  checkOverrides(parts)
  const component = defineComponent({
    name: 'MapView',
    inheritAttrs: false,
    props: {
      place: String,
      zoom: { type: Number, required: true },
      markers: Array as PropType<MapDrawing['markers']>,
      routes: Array as PropType<MapDrawing['routes']>
    },
    setup(props) {
      const controls = useComponents(parts)
      const logic = createMapLogic(props, useInstanceContext())
      return () => {
        const { MapCanvas, Button, Text } = required(controls, names)
        const signal = logic.signal()
        const message = formatMapMessage(logic.failed.value, logic.busy.value, logic.status.value, props.place)
        return h('div', { class: 'imd-map', 'aria-busy': logic.busy.value }, [
          h(MapCanvas, {
            key: logic.generation.value,
            zoom: props.zoom,
            signal,
            onReady(value: unknown) {
              if (!signal.aborted) logic.ready(value)
            },
            onFailure() {
              if (!signal.aborted) logic.unavailable()
            }
          }),
          h(Text, { role: 'status' }, () => message),
          logic.failed.value && h(Button, { onPress: logic.restart }, () => '重试地图'),
          logic.retry.value && h(Button, { onPress: () => logic.locate(logic.retry.value) }, () => '重试定位')
        ])
      }
    }
  })
  return { ...mapContract, fallback: mapFallback, component }
}
