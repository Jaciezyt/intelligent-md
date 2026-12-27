import { defineComponent, h, ref, watch, type Component } from 'vue'
import { useComponents, useInstanceContext, type UIComponent, type UILibrary } from '@intelligent-md/vue'
import { mapContract, mapFallback, point, type Point, type Bounds } from './contract.ts'

// A provider emits ready once it can accept commands. It owns the canvas,
// listens for abort and cleans up any late resources it creates.
export type MapController = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: Point): void
  fitBounds(bounds: Bounds): void
  onZoomEnd(listener: () => void): () => void
}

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

const names = ['MapCanvas', 'Button', 'Text'] as const
export function mapView(parts: Partial<Record<typeof names[number], UIComponent>> = {}) {
  checkOverrides(parts)
  const component = defineComponent({
    name: 'MapView',
    inheritAttrs: false,
    props: { place: String, zoom: { type: Number, required: true } },
    setup(props) {
      const controls = useComponents(parts)
      const ctx = useInstanceContext()
      const status = ref('')
      const retry = ref('')
      const failed = ref(false)
      const busy = ref(false)
      let map: MapController | undefined
      let pending: AbortController | undefined
      let closed = false
      let syncing = false
      const generation = ref(0)
      let attempt = new AbortController()
      let expected = props.zoom
      const resources: Array<() => void> = []
      function cancel() {
        pending?.abort()
        pending = undefined
        busy.value = false
        retry.value = status.value = ''
      }
      function disconnect() {
        cancel()
        map = undefined
        for (const stop of resources.splice(0).reverse()) {
          try {
            stop()
          } catch { /* Continue releasing independent resources. */ }
        }
      }
      function release() {
        disconnect()
        attempt.abort()
      }
      ctx.onDispose(() => {
        closed = true
        release()
      })
      async function locate(value: string) {
        const place = value.trim()
        if (!place) {
          cancel()
          status.value = '请输入地点'
          throw new Error('INVALID_INPUT')
        }
        if (!map || closed || !ctx.canCall('geocode')) return
        cancel()
        const task = pending = new AbortController()
        busy.value = true
        try {
          const result = await ctx.call('geocode', { place }, { signal: task.signal, group: 'location', output: point })
          if (pending !== task || !map || !ctx.canCall('geocode')) return
          map.panTo(result as Point)
          status.value = place
        } catch (error) {
          if (pending !== task) return
          const code = error instanceof Error ? error.message : ''
          if (code === 'CANCELLED') return
          status.value = code === 'PLACE_NOT_FOUND' ? '未找到地点' : code === 'SERVICE_TIMEOUT' ? '定位超时' : '定位失败'
          if (code !== 'PLACE_NOT_FOUND') retry.value = place
        } finally {
          if (pending === task) {
            busy.value = false
            pending = undefined
          }
        }
      }
      function unavailable() {
        if (closed || failed.value) return
        failed.value = true
        release()
        ctx.report('RENDER_FAILED', 'map')
      }
      function syncZoom() {
        if (!map || syncing || map.getZoom() === expected) return
        syncing = true
        try {
          map.setZoom(expected)
        } finally {
          syncing = false
        }
      }
      function readZoom(instance: MapController) {
        if (map !== instance || syncing) return
        try {
          const value = instance.getZoom()
          if (value === expected) return
          if (ctx.emit('zoomChange', value)) expected = value
          else syncZoom()
        } catch { unavailable() }
      }
      function initialLocation(place: string) {
        if (!place.trim()) status.value = '请输入地点'
        else void locate(place)
      }
      watch(() => props.zoom, zoom => {
        expected = zoom
        try {
          syncZoom()
        } catch {
          unavailable()
        }
      })
      watch(() => props.place, (place, previous) => {
        cancel()
        if (!place || !map) return
        // A newly restored permission must wait for an explicit click.
        if (previous === undefined) {
          const trimmed = place.trim()
          if (trimmed) retry.value = trimmed
          else status.value = '请输入地点'
        } else initialLocation(place)
      })
      function ready(instance: unknown) {
        if (closed || failed.value || (map && map === instance)) return
        try {
          if (!isController(instance)) return unavailable()
          if (map) disconnect()
          map = instance
          syncZoom()
          const stop = instance.onZoomEnd(() => readZoom(instance))
          if (typeof stop !== 'function') return unavailable()
          resources.push(stop)
          resources.push(ctx.handle('fitBounds', input => {
            const { southWest: sw, northEast: ne } = input as Bounds
            if (sw.lat >= ne.lat || sw.lng >= ne.lng) {
              status.value = '范围无效'
              throw new Error('INVALID_INPUT')
            }
            cancel()
            try {
              instance.fitBounds(input as Bounds)
              readZoom(instance)
            } catch (error) {
              status.value = '无法调整范围'
              throw error
            }
          }))
          resources.push(ctx.handle('flyTo', input => locate((input as { place: string }).place)))
          ctx.resolve('RENDER_FAILED', 'map')
          if (props.place) initialLocation(props.place)
        } catch { unavailable() }
      }
      function restart() {
        if (closed || !failed.value) return
        attempt = new AbortController()
        failed.value = false
        generation.value++
      }
      return () => {
        const { MapCanvas, Button, Text } = required(controls, names)
        const { signal } = attempt
        const message = failed.value
          ? (props.place ? props.place + ' 地图不可用' : '地图不可用')
          : busy.value ? '定位中…' : status.value
        return h('div', { class: 'imd-map', 'aria-busy': busy.value }, [
          h(MapCanvas, {
            key: generation.value,
            zoom: props.zoom,
            signal,
            onReady(value: unknown) { if (!signal.aborted) ready(value) },
            onFailure() { if (!signal.aborted) unavailable() }
          }),
          h(Text, { role: 'status' }, () => message),
          failed.value && h(Button, { onPress: restart }, () => '重试地图'),
          retry.value && h(Button, { onPress: () => locate(retry.value) }, () => '重试定位')
        ])
      }
    }
  })
  return { ...mapContract, fallback: mapFallback, component }
}
