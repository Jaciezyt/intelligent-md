import { defineAsyncComponent, defineComponent, h } from 'vue'
import type { EChartsOption } from 'echarts'
import type { Shape } from '@intelligent-md/core'
import { definePreset, scopePreset, type ExplicitRegistration, type Preset, type PresetScopeOptions } from '@intelligent-md/runtime'

export type ElementChartsOptions = PresetScopeOptions<'VChartBar'> & { loadingLabel?: string }

export function createChartSkeleton(label = 'Loading chart') {
  return defineComponent({
    name: 'ElementChartSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-el-skel imd-el-skel-chart', role: 'status', 'aria-busy': 'true', 'aria-label': label })
  })
}

type PartialBars = {
  unit?: string
  labels?: string[]
  series?: Array<{ name?: string; values?: number[] }>
}

function bars({ labels = [], series = [], unit = '' }: PartialBars): EChartsOption {
  return {
    animation: false,
    color: ['#337ecc', '#189879', '#e6a23c', '#9b67ca'],
    grid: { left: 38, right: 16, top: 54, bottom: 32 },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
    legend: { top: 4, itemGap: 14, itemWidth: 16, itemHeight: 10 },
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: unit, nameGap: 8 },
    series: series.filter(Boolean).map(({ name = '', values = [] }) => ({
      type: 'bar',
      name,
      data: values,
      barMaxWidth: 36,
      itemStyle: { borderRadius: [4, 4, 0, 0] }
    }))
  }
}

const text = { type: 'string', maxLength: 64 } as const
const label = { ...text, required: true } as const
const data: Shape = {
  type: 'object',
  required: true,
  fields: {
    unit: text,
    labels: { type: 'array', required: true, items: label, minLength: 1, maxLength: 48 },
    series: {
      type: 'array',
      required: true,
      minLength: 1,
      maxLength: 8,
      items: { type: 'object', fields: {
        name: label,
        values: { type: 'array', required: true, items: { type: 'number' }, minLength: 1, maxLength: 48 }
      } }
    }
  }
}

// Only accept bounded data from the document. Chart options stay host-owned.
export const presetElementPlusCharts = definePreset((options: ElementChartsOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const skeleton = createChartSkeleton(options.loadingLabel)
  const VChartBar: ExplicitRegistration = {
    component: defineAsyncComponent({ loader: () => import('./bar-chart.ts'), loadingComponent: skeleton, delay: 0 }),
    skeleton,
    preview: { partial: true, require: ['data.labels', 'data.series.values'] },
    contract: { content: 'none', props: { data, autoresize: { type: 'boolean', default: true } } },
    props: { data: 'option' },
    encode: { data: bars }
  }
  return scopePreset({ name: '@intelligent-md/preset-element-plus/charts', components: { VChartBar } }, options)
})
