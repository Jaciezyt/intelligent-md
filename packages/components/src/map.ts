import { defineComponent, h, onMounted, ref, watch } from 'vue'
import { useInstanceContext } from '@intelligent-md/vue'
import { point } from './map-contract.ts'

export type Point = { lat: number; lng: number }
type Bounds = { southWest: Point; northEast: Point }
export type MapAdapter = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: Point): void
  fitBounds(bounds: Bounds): void
  onZoomEnd(listener: () => void): () => void
  resize(): void
  destroy(): void
}
type Factory = (container: HTMLElement, zoom: number) => MapAdapter | Promise<MapAdapter>

export function createMapView(create: Factory) {
  return defineComponent({
    name: 'MapView', inheritAttrs: false,
    props: { place: String, zoom: { type: Number, required: true } },
    setup(props) {
      const ctx = useInstanceContext()
      const root = ref<HTMLElement>()
      const status = ref(''), retry = ref(''), failed = ref(false), busy = ref(false)
      let map: MapAdapter | undefined, pending: AbortController | undefined
      let closed = false, starting = false, syncing = false
      let expected = props.zoom
      let resources: Array<() => void> = []
      function cancel() {
        pending?.abort()
        pending = undefined
        busy.value = false
        retry.value = status.value = ''
      }
      function release() {
        cancel()
        map = undefined
        for (const stop of resources.splice(0).reverse()) {
          try { stop() } catch { /* Continue releasing independent resources. */ }
        }
      }
      ctx.onDispose(() => { closed = true; release() })
      async function locate(value: string) {
        const place = value.trim()
        if (!place) { status.value = '请输入地点'; throw new Error('INVALID_INPUT') }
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
          if (pending === task) { busy.value = false; pending = undefined }
        }
      }
      function unavailable() {
        release()
        if (!closed) { failed.value = true; ctx.report('RENDER_FAILED', 'map') }
      }
      function syncZoom() {
        if (!map || syncing || map.getZoom() === expected) return
        syncing = true
        try { map.setZoom(expected) } finally { syncing = false }
      }
      function readZoom(instance: MapAdapter) {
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
        try { syncZoom() } catch { unavailable() }
      })
      watch(() => props.place, (place, previous) => {
        cancel()
        if (!place || !map) return
        // A newly restored permission must wait for an explicit click.
        if (previous === undefined) retry.value = place.trim()
        else initialLocation(place)
      })
      async function measure() {
        const el = root.value
        if (closed || starting || !el?.clientWidth || !el.clientHeight || failed.value) return
        if (map) {
          try { map.resize() } catch { unavailable() }
          return
        }
        starting = true
        try {
          const instance = await create(el, props.zoom)
          if (closed) { instance.destroy(); return }
          map = instance
          resources.push(() => instance.destroy())
          syncZoom()
          resources.push(instance.onZoomEnd(() => readZoom(instance)))
          resources.push(ctx.handle('fitBounds', input => {
            const { southWest: sw, northEast: ne } = input as Bounds
            if (sw.lat >= ne.lat || sw.lng >= ne.lng) { status.value = '范围无效'; throw new Error('INVALID_INPUT') }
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
        } catch { unavailable() } finally { starting = false }
      }
      onMounted(() => {
        const observer = new ResizeObserver(measure)
        observer.observe(root.value!)
        ctx.onDispose(() => observer.disconnect())
        void measure()
      })
      return () => h('div', { class: 'imd-map', 'aria-busy': busy.value }, [
        h('div', { ref: root, style: { height: '260px' }, 'aria-label': '行程地图' }),
        h('span', { role: 'status' }, failed.value ? (props.place ?? '') + ' 地图不可用' : busy.value ? '定位中…' : status.value),
        failed.value ? h('button', { onClick: () => { failed.value = false; void measure() } }, '重试地图') : null,
        retry.value ? h('button', { onClick: () => locate(retry.value) }, '重试定位') : null
      ])
    }
  })
}
