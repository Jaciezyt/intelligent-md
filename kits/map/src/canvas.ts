import { defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue'
import { mapView, type MapController } from './view.ts'
export type { Point, Bounds } from './contract.ts'
export type { MapController } from './view.ts'

export type MapAdapter = MapController & {
  resize(): void
  destroy(): void
}
export type MapFactory = (container: HTMLElement, zoom: number) => MapAdapter | Promise<MapAdapter>

// Optional bridge for imperative DOM-based SDKs. The view can also use a
// declarative Vue canvas directly, without this entry or a ResizeObserver.
export function createMapCanvas(create: MapFactory) {
  return defineComponent({
    name: 'SdkMapCanvas',
    props: {
      zoom: { type: Number, required: true },
      signal: { type: Object as PropType<AbortSignal>, required: true }
    },
    emits: ['ready', 'failure'],
    setup(props, { emit }) {
      const root = ref<HTMLElement>()
      let observer: ResizeObserver | undefined
      let map: MapAdapter | undefined
      let closed = false
      let starting = false
      let pendingResize = false
      function dispose() {
        if (closed) return
        closed = true
        observer?.disconnect()
        props.signal.removeEventListener('abort', dispose)
        try {
          map?.destroy()
        } catch { /* A failed SDK must not interrupt session teardown. */ }
      }
      async function measure() {
        const el = root.value
        if (closed || !el?.clientWidth || !el.clientHeight) return
        if (starting) {
          pendingResize = true
          return
        }
        try {
          if (map) {
            map.resize()
            return
          }
          starting = true
          const instance = await create(el, props.zoom)
          if (closed) {
            instance.destroy()
            return
          }
          map = instance
          if (pendingResize) {
            pendingResize = false
            instance.resize()
          }
          emit('ready', instance)
        } catch {
          if (!closed) emit('failure')
        } finally { starting = false }
      }
      onMounted(() => {
        if (props.signal.aborted) return
        props.signal.addEventListener('abort', dispose, { once: true })
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(measure)
          observer.observe(root.value!)
        }
        void measure()
      })
      onBeforeUnmount(dispose)
      return () => h('div', { ref: root, style: { height: '260px' }, 'aria-label': '行程地图' })
    }
  })
}

// Convenience entry pairing a DOM SDK factory with standard HTML controls.
export function createMapView(create: MapFactory) {
  return mapView({
    MapCanvas: createMapCanvas(create),
    Text: 'span',
    Button: { component: 'button', events: { press: 'click' } }
  }).component
}
