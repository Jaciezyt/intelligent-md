import { ElButton, ElSlider } from 'element-plus'
import type { Shape } from '@intelligent-md/core'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetElementPlusFunctionPlot } from '@intelligent-md/preset-element-plus/function-plot'
import { presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
import { createElementSkeletons } from '@intelligent-md/preset-element-plus/skeletons'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import { zhPlotLabels } from '../shared/preset-labels.ts'
import { assets } from '../shared/media.ts'
import { charts, interval, viewport } from './charts.ts'

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const tone = { type: 'enum', values: ['primary', 'success', 'warning', 'danger', 'info'] } as const

const zhLabels = {
  image: '图片加载中',
  alert: '提示加载中',
  statistic: '指标加载中',
  progress: '进度加载中',
  slider: '滑块加载中',
  rate: '评分加载中',
  input: '输入框加载中',
  switch: '开关加载中',
  checkbox: '选项加载中',
  button: '按钮加载中'
}

const skeletons = createElementSkeletons(zhLabels)

function input(component: object, modelValue: Shape, props: Record<string, Shape>, content: 'none' | 'inline' = 'none'): Registration {
  return {
    component,
    contract: {
      content,
      props: { modelValue, ariaLabel: text, ...props },
      model: { prop: 'modelValue', event: 'change' },
      events: { change: modelValue }
    },
    events: { change: 'update:modelValue' }
  }
}

const demoComponents = {
  ...charts,
  ElMapSlider: {
    ...input(ElSlider, viewport, {
      min: { type: 'enum', values: [0], default: 0 },
      max: { type: 'enum', values: [18], default: 18 },
      showInput: flag
    }),
    skeleton: skeletons.SliderSkeleton,
    encode: { modelValue: (view: { zoom: number }) => view.zoom },
    decode: { change: (zoom: number) => ({ zoom }) }
  },
  ElLocateButton: {
    component: ElButton,
    skeleton: skeletons.ButtonSkeleton,
    contract: {
      content: 'inline',
      props: { type: tone, value: { type: 'integer', min: 0, max: 18, default: 14 }, view: viewport },
      model: { prop: 'view', event: 'change' },
      events: { change: viewport }
    },
    props: { view: 'data-zoom' },
    encode: { view: (view: { zoom: number }) => view.zoom },
    events: { change: 'click' },
    // A new locate request should recenter even after panning at the same zoom.
    decode: { change: (event: MouseEvent) => ({ zoom: Number((event.currentTarget as HTMLButtonElement).value), locate: event.timeStamp }) }
  },
  ElRangeSlider: {
    ...input(ElSlider, interval, {
      range: { type: 'enum', values: [true], default: true },
      min: { type: 'enum', values: [0], default: 0 },
      max: { type: 'enum', values: [8], default: 8 },
      step: { type: 'number', min: 0.01, max: 1, default: 0.1 },
      rangeStartLabel: text,
      rangeEndLabel: text
    }),
    skeleton: skeletons.SliderSkeleton
  }
} satisfies Record<string, Registration>

export const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      optional: true,
      images: {
        keys: Object.keys(assets),
        resolve: key => assets[key].src
      },
      labels: zhLabels
    }),
    presetElementPlusFunctionPlot({ labels: zhPlotLabels }),
    presetElementPlusCharts({ loadingLabel: '图表加载中' })
  ],
  components: demoComponents
})
