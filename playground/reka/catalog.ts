import { defineComponent, h } from 'vue'
import { createIntelligentMD, type ComponentRegistry, type Registration } from '@intelligent-md/runtime'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'
import { createMapCanvas } from '@intelligent-md/map/canvas'
import { mapView } from '@intelligent-md/map/view'
import { geocode } from '../places.ts'
import {
  RekaAccordionItemView,
  RekaAccordionView,
  RekaButtonView,
  RekaCardView,
  RekaCheckboxView,
  RekaProgressView,
  RekaSeparatorView,
  RekaSwitchView,
  RekaToggleView,
  rekaSlider
} from './primitives.ts'

const MapCanvas = createMapCanvas(async (el, zoom) => {
  const { leafletMap } = await import('../leaflet.ts')
  return leafletMap(el, zoom)
})

const MapSkeleton = defineComponent({
  name: 'RekaMapSkeleton',
  props: { place: String },
  setup: props => () => h('div', { class: 'imd-map rk-map-skel', role: 'status', 'aria-busy': 'true' }, [
    h('div', { class: 'rk-skel-box' }),
    h('span', props.place ? '正在定位 ' + props.place + '…' : '地图加载中…')
  ])
})

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const percentage = { type: 'number', min: 0, max: 100, default: 0 } as const

function booleanControl(component: object, prop: 'checked' | 'pressed'): Registration {
  return {
    component,
    contract: {
      content: 'inline',
      props: { [prop]: flag },
      model: { prop, event: 'change' },
      events: { change: flag }
    },
    events: { change: 'update:' + prop }
  }
}

export const ui = { Plot, MapCanvas, Text: 'span' }

const baseComponents: ComponentRegistry = {
  Slider: rekaSlider,
  Button: { component: RekaButtonView, events: { press: 'click' } },
  Card: { component: RekaCardView, preview: 'partial' },
  RekaProgress: {
    component: RekaProgressView,
    preview: { partial: true, require: ['label'] },
    contract: {
      content: 'none',
      props: { label: text, value: percentage },
      model: { prop: 'value', event: 'change' },
      events: { change: percentage }
    }
  },
  RekaCheckbox: booleanControl(RekaCheckboxView, 'checked'),
  RekaSwitch: booleanControl(RekaSwitchView, 'checked'),
  RekaToggle: booleanControl(RekaToggleView, 'pressed'),
  RekaSeparator: { component: RekaSeparatorView, preview: true, skeleton: false, contract: { content: 'none', props: {} } },
  RekaAccordion: {
    component: RekaAccordionView,
    preview: true,
    skeleton: false,
    contract: { content: 'blocks', props: { defaultOpen: text } }
  },
  RekaAccordionItem: {
    component: RekaAccordionItemView,
    preview: true,
    skeleton: false,
    contract: {
      content: 'blocks',
      props: {
        value: { type: 'string', required: true },
        title: { type: 'string', required: true }
      }
    }
  },
  FunctionPlot: {
    ...functionPlotView({ Text: 'strong' }),
    preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
  },
  Map: { ...mapView(), skeleton: MapSkeleton }
}

// Keep built-in layouts enabled so Reka UI demonstrates headless primitives + built-in responsive layouts.
export const runtime = createIntelligentMD({
  components: baseComponents,
  markdown: { hr: 'RekaSeparator' },
  services: { geocode }
})

let elementSliderCache: Registration | undefined

export async function swapSliderProvider(useElement: boolean) {
  if (!useElement) {
    runtime.replaceComponents({ ...baseComponents, Slider: rekaSlider })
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
