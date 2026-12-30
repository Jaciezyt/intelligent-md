import { defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue'
import { mapView } from './view.ts'
import { mountMap, type MapFactory } from './adapter.ts'

export type { Point, Bounds } from './contract.ts'
export type { MapAdapter, MapController, MapFactory } from './adapter.ts'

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
      let dispose: (() => void) | undefined
      onMounted(() => {
        dispose = mountMap(root.value!, create, () => ({
          zoom: props.zoom,
          signal: props.signal,
          onReady: instance => emit('ready', instance),
          onFailure: () => emit('failure')
        }))
      })
      onBeforeUnmount(() => dispose?.())
      return () => h('div', { ref: root, style: { height: '260px', position: 'relative' }, 'aria-label': '行程地图' })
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
