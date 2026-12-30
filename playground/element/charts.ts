import { defineAsyncComponent, defineComponent, h } from 'vue'
import type { EChartsOption, LineSeriesOption } from 'echarts'
import type { Shape } from '@intelligent-md/core'
import type { Registration } from '@intelligent-md/runtime'
import type { Bars } from '../shared/topics.ts'
import { places } from '../places.ts'

const ChartSkeleton = defineComponent({
  name: 'ElementChartSkeleton',
  inheritAttrs: false,
  setup: () => () => h('div', { class: 'imd-el-skel imd-el-skel-chart', role: 'status', 'aria-busy': 'true', 'aria-label': '图表加载中' })
})

// Load the library only when a document actually includes a chart.
const VChart = defineAsyncComponent({ loader: () => import('./echarts.ts'), loadingComponent: ChartSkeleton, delay: 0 })
const GeoChart = defineAsyncComponent({ loader: () => import('./geo.ts'), loadingComponent: ChartSkeleton, delay: 0 })
const blue = '#337ecc'
const green = '#189879'
const grey = '#818a9d'
const plot = {
  animation: false,
  color: [blue, green, '#e6a23c', '#9b67ca'],
  grid: { left: 38, right: 16, top: 54, bottom: 32 },
  tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
  legend: { top: 4, itemGap: 14, itemWidth: 16, itemHeight: 10 }
} satisfies EChartsOption

type PartialBars = {
  unit?: string
  labels?: string[]
  series?: Array<{ name?: string; values?: number[] }>
}

function bars({ labels = [], series = [], unit = '' }: PartialBars | Omit<Bars, 'title'>): EChartsOption {
  return {
    ...plot,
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

const round = (n: number) => Number(n.toFixed(3))
function curve(name: string, start: number, end: number, f: (x: number) => number): LineSeriesOption {
  return {
    name,
    type: 'line',
    showSymbol: false,
    lineStyle: { width: 2.5 },
    data: Array.from({ length: 301 }, (_, i) => {
      const x = start + (end - start) * i / 300
      return [round(x), round(f(x))]
    })
  }
}

function quadratic(a: number): EChartsOption {
  return {
    ...plot,
    xAxis: { min: -1, max: 5 },
    yAxis: { min: -5, max: 9 },
    series: [curve('y = ' + a + ' (x − 2)² − 1', -1, 5, x => a * (x - 2) ** 2 - 1)]
  }
}

function trig(): EChartsOption {
  return {
    ...plot,
    xAxis: { min: -6.5, max: 6.5, axisLabel: { hideOverlap: true } },
    yAxis: { min: -1.35, max: 1.35 },
    series: [curve('sin(x)', -6.5, 6.5, Math.sin), curve('cos(x)', -6.5, 6.5, Math.cos)]
  }
}

function meanValue(interval: number[]): EChartsOption {
  const a = Math.min(...interval)
  const b = Math.max(...interval)
  const c = (a + b) / 2
  const f = (x: number) => 6 - 0.17 * x ** 2
  const k = -0.34 * c
  const line = (name: string, x: number, color: string): LineSeriesOption => ({
    name,
    type: 'line',
    showSymbol: false,
    lineStyle: { color, type: name === '割线' ? 'dashed' : 'solid' },
    data: [0, 8].map(t => [t, f(x) + k * (t - x)])
  })
  const valid = a < b
  return {
    ...plot,
    color: [blue, grey, green],
    legend: { ...plot.legend, selectedMode: false },
    title: {
      text: valid ? 'a = ' + a + '     c = ' + round(c) + '     b = ' + b + '     斜率 ' + round(k) : '请拉开两个端点，使 a < b',
      left: 'center',
      bottom: 0,
      textStyle: { fontSize: 12, fontWeight: 'normal', color: '#606266' }
    },
    grid: { ...plot.grid, top: 40, bottom: 52 },
    xAxis: { min: 0, max: 8 },
    yAxis: { min: -6, max: 8 },
    series: [
      curve('f(x)', 0, 8, f),
      ...(valid ? [line('割线', a, grey), line('切线', c, green)] : []),
      {
        type: 'scatter',
        symbolSize: 9,
        z: 4,
        tooltip: { show: false },
        data: [a, b, c].map((x, i) => ({
          value: [x, f(x)],
          itemStyle: { color: i === 2 ? green : blue, opacity: 1 }
        }))
      }
    ]
  }
}

type Viewport = { zoom: number; locate?: number }
export const viewport: Shape = {
  type: 'object',
  default: { zoom: 12 },
  fields: { zoom: { type: 'integer', min: 0, max: 18, required: true }, locate: { type: 'number' } }
}

function westLake({ zoom, locate }: Viewport): EChartsOption {
  const center = places.get('西湖')!
  return {
    animation: false,
    backgroundColor: '#eef4eb',
    geo: {
      map: 'west-lake',
      roam: 'move',
      layoutCenter: ['50%', '50%'],
      layoutSize: '64%',
      ...(locate !== undefined && { center: [center.lng, center.lat] }),
      zoom: 2 ** ((zoom - 13) / 3),
      aspectScale: 0.86,
      itemStyle: { areaColor: '#a9d9f7', borderColor: '#479dda', borderWidth: 1.5 },
      emphasis: { disabled: true }
    },
    series: [{
      type: 'scatter',
      coordinateSystem: 'geo',
      symbolSize: 10,
      silent: true,
      label: { show: true, position: 'bottom', formatter: '{b}', color: '#225560', fontWeight: 'bold' },
      itemStyle: { color: '#0c8179', opacity: 1, borderColor: '#fff', borderWidth: 2 },
      data: Array.from(places, ([name, { lng, lat }]) => ({ name, value: [lng, lat] }))
    }]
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

export const interval: Shape = {
  type: 'array',
  items: { type: 'number', min: 0, max: 8 },
  minLength: 2,
  maxLength: 2,
  default: [4, 6]
}

// Register the same VChart for different, bounded inputs. Documents can't set
// arbitrary options, formatters, URLs or scripts.
function chart<T>(prop: string, shape: Shape, toOption: (value: T) => EChartsOption, bound = true): Registration {
  return {
    component: VChart,
    skeleton: ChartSkeleton,
    contract: {
      content: 'none',
      props: { [prop]: shape, autoresize: { type: 'boolean', default: true } },
      ...(bound && { model: { prop, event: 'change' }, events: { change: shape } })
    },
    props: { [prop]: 'option' },
    encode: { [prop]: toOption }
  }
}

export const charts = {
  VChartBar: {
    ...chart('data', data, bars, false),
    preview: { partial: true as const, require: ['data.labels', 'data.series.values'] }
  },
  VChartTrig: {
    ...chart('functions', { type: 'enum', values: ['sin-cos'], default: 'sin-cos' }, trig, false),
    preview: true as const
  },
  VChartQuadratic: chart('a', { type: 'number', min: -3, max: 3, default: 1 }, quadratic),
  VChartMeanValue: chart('interval', interval, meanValue),
  VChartMap: {
    ...chart('view', viewport, westLake),
    component: GeoChart
  }
}
