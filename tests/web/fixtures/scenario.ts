import { defineComponent, h, reactive, ref } from 'vue'
import { ElSlider } from 'element-plus'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import { createMapView, mapContract, mapFallback, point, placeInput } from '@intelligent-md/map'
import { localMap, places } from './adapters.ts'
import type { Format } from './playback.ts'

export const nativeSlider = {
  component: defineComponent({
    props: { label: String, value: Number, min: Number, max: Number, step: Number },
    emits: ['change'],
    setup(props, { emit }) {
      return () => h('input', {
        type: 'range',
        role: 'slider',
        class: 'native-slider',
        'aria-label': props.label,
        'aria-valuenow': props.value,
        min: props.min,
        max: props.max,
        step: props.step,
        value: props.value,
        onInput: (event: Event) => emit('change', (event.target as HTMLInputElement).valueAsNumber)
      })
    }
  })
} satisfies Registration

export const elementSlider = {
  component: ElSlider,
  props: { value: 'modelValue', label: 'ariaLabel' },
  events: { change: 'update:modelValue' }
} satisfies Registration

export function scenario(format: Format, provider: string, capability: string, initialFault: string, initial: { zoom: number; osm?: boolean }) {
  const counts = reactive({ mounts: 0, destroyed: 0, listeners: 0, queries: 0, cancelled: 0, pans: 0, resizes: 0, settled: 0 })
  const events = reactive<string[]>([])
  const interactions: string[] = []
  const fault = ref(initialFault)
  const online = ref(Boolean(initial.osm))
  const tileFailed = ref(false)
  const swapped = ref(false)
  const pulse = ref(0)
  const waiting = reactive(new Map<number, () => void>())
  let fail = capability === 'fail'
  const MapView = createMapView(async (el, zoom) => {
    // Vue can mount siblings in reverse order after a configuration change.
    if (fail && el === el.closest('article')?.querySelector('.imd-map > div')) {
      fail = false
      throw new Error('SDK unavailable')
    }
    const factory = provider === 'leaflet'
      ? (await import('../../../playground/leaflet.ts')).createTourMap({ online, failed: tileFailed })
      : localMap
    const adapter = factory(el, zoom)
    const id = ++counts.mounts
    events.push('地图 ' + id + ' 挂载 · ' + zoom)
    el.dataset.initial = String(zoom)
    return {
      ...adapter,
      panTo(p) {
        adapter.panTo(p)
        counts.pans++
        events.push('地图 ' + id + ' 移动')
      },
      resize() {
        adapter.resize()
        counts.resizes++
      },
      onZoomEnd(fn) {
        const stop = adapter.onZoomEnd(fn)
        counts.listeners++
        return () => {
          stop()
          counts.listeners--
        }
      },
      destroy() {
        adapter.destroy()
        counts.destroyed++
        events.push('地图 ' + id + ' 销毁')
      }
    }
  })
  const common = {
    Map: { ...mapContract, fallback: mapFallback, component: capability === 'null' ? null : MapView },
    Card: { component: 'div', preview: false },
    Button: { component: 'button', events: { press: 'click' } }
  }
  const runtime = createIntelligentMD({
    components: { ...common, Slider: elementSlider },
    timeoutMs: 5000,
    services: capability === 'offline' ? {} : {
      geocode: {
        input: placeInput,
        output: point,
        async run(input, { signal }) {
          const n = ++counts.queries
          const mode = fault.value
          const start = performance.now()
          events.push('查询 ' + n + ' 开始 · ' + mode)
          const abort = () => {
            counts.cancelled++
            events.push('查询 ' + n + ' 取消')
          }
          signal.addEventListener('abort', abort, { once: true })
          try {
            await new Promise<void>(resolve => {
              if (mode === 'manual') waiting.set(n, resolve)
              else setTimeout(resolve, mode === 'timeout' ? 5300 : mode === 'slow' ? 850 : 20)
            })
            const p = places.get((input as { place: string }).place)
            if (!p || mode === 'empty') throw new Error('PLACE_NOT_FOUND')
            return mode === 'invalid' ? { lat: 120, lng: 0 } : p
          } finally {
            signal.removeEventListener('abort', abort)
            counts.settled++
            events.push('查询 ' + n + ' 完成 · ' + Math.round(performance.now() - start) + ' ms')
            setTimeout(() => {
              pulse.value++
            }, 0)
          }
        }
      }
    }
  })
  const session = runtime.open({ documentId: 'tour', format, initialState: { zoom: initial.zoom, second: 12 } })
  let old = ''
  session.subscribe(frame => {
    const state = JSON.stringify(frame.state)
    if (state !== old) {
      events.push('状态 ' + state)
      old = state
    }
  })
  function swap() {
    swapped.value = !swapped.value
    runtime.replaceComponents({ ...common, Slider: swapped.value ? nativeSlider : elementSlider })
  }
  function metrics() {
    const instances = session.instances()
    return { ...counts, active: runtime.activeRequests(), handlers: instances.reduce((n, i) => n + i.actions.length, 0), instances: instances.length }
  }
  function complete(n: number) {
    waiting.get(n)?.()
    waiting.delete(n)
  }
  function dispose() {
    session.dispose()
    for (const n of waiting.keys()) complete(n)
  }
  return { session, runtime, counts, metrics, fault, online, tileFailed, interactions, events, swapped, swap, pulse, waiting, complete, dispose }
}
