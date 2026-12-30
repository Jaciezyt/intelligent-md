import { defineComponent, h, ref } from 'vue'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'
import { createMapCanvas } from '@intelligent-md/map/canvas'
import { mapView } from '@intelligent-md/map/view'
import { presetReka } from '@intelligent-md/preset-reka'
import { geocode } from '../places.ts'

const MapCanvas = defineComponent({
  name: 'RekaMapCanvas',
  inheritAttrs: false,
  props: {
    zoom: { type: Number, required: true },
    signal: { type: AbortSignal, required: true }
  },
  setup(props, { attrs }) {
    const online = ref(true)
    const failed = ref(false)
    const Canvas = createMapCanvas(async (el, zoom, signal) => {
      const { createTourMap } = await import('../leaflet.ts')
      signal?.throwIfAborted()
      return createTourMap({ online, failed })(el, zoom)
    })
    return () => [
      h('label', { class: 'rk-basemap' }, [
        '底图',
        h('select', {
          value: online.value ? 'osm' : 'offline',
          onChange(event: Event) {
            online.value = (event.target as HTMLSelectElement).value === 'osm'
          }
        }, [
          h('option', { value: 'osm' }, 'OpenStreetMap（联网）'),
          h('option', { value: 'offline' }, '离线示意图')
        ])
      ]),
      h(Canvas, { ...attrs, ...props }),
      failed.value && h('span', { role: 'alert' }, '在线底图加载失败，请检查网络或切换到离线示意图。')
    ]
  }
})

const MapSkeleton = defineComponent({
  name: 'RekaMapSkeleton',
  props: { place: String },
  setup: props => () => h('div', { class: 'imd-map rk-map-skel', role: 'status', 'aria-busy': 'true' }, [
    h('div', { class: 'rk-skel-box' }),
    h('span', props.place ? '正在定位 ' + props.place + '…' : '地图加载中…')
  ])
})

const reka = presetReka({ labels: { value: '数值', progress: '进度' } })

const extraComponents = {
  FunctionPlot: {
    ...functionPlotView({ Text: 'strong' }),
    preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
  },
  Map: { ...mapView(), skeleton: MapSkeleton }
}

const baseComponents = {
  ...reka.components,
  ...extraComponents
}

// Keep built-in layouts enabled so Reka UI demonstrates headless primitives + built-in responsive layouts.
export const runtime = createIntelligentMD({
  presets: [reka],
  components: extraComponents,
  ui: { Plot, MapCanvas },
  services: { geocode }
})

let elementSliderCache: Registration | undefined

export async function swapSliderProvider(useElement: boolean) {
  if (!useElement) {
    runtime.replaceComponents(baseComponents)
    return
  }
  if (!elementSliderCache) {
    const [{ ElSlider }] = await Promise.all([
      import('element-plus'),
      import('element-plus/theme-chalk/base.css'),
      import('element-plus/theme-chalk/el-slider.css'),
      import('element-plus/theme-chalk/el-tooltip.css')
    ])
    elementSliderCache = {
      component: ElSlider,
      props: { value: 'modelValue', label: 'ariaLabel' },
      events: { change: 'update:modelValue' }
    }
  }
  runtime.replaceComponents({ ...baseComponents, Slider: elementSliderCache })
}
