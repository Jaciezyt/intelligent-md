import { defineAsyncComponent, defineComponent, h, type PropType } from 'vue'
import type { EChartsOption } from 'echarts'
import {
  bindChartContracts,
  defaultChartLabels,
  normalizeCartesianData,
  normalizePieData,
  type CartesianChartProps,
  type ChartContractName,
  type ChartLabels,
  type PieChartProps
} from '@intelligent-md/preset-contract/charts'
import {
  definePreset,
  scopePreset,
  type ExplicitRegistration,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'

export type ElementChartComponentName = ChartContractName

export type ElementChartsOptions = PresetScopeOptions<ElementChartComponentName> & {
  skeletons?: boolean
  autoresize?: boolean
  animate?: boolean
  colors?: readonly string[]
  labels?: Partial<ChartLabels>
}

export type ElementChartBuildOptions = {
  animate?: boolean
  colors?: readonly string[]
}

const defaultColors = ['#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399', '#8b5cf6'] as const

export function createElementChartSkeleton(label = defaultChartLabels.loading) {
  return defineComponent({
    name: 'ElementChartSkeleton',
    inheritAttrs: false,
    props: { height: Number },
    setup: props => () => h('div', {
      class: 'imd-el-skel imd-el-skel-chart',
      style: props.height ? { height: `${props.height}px` } : undefined,
      role: 'status',
      'aria-busy': 'true',
      'aria-label': label
    })
  })
}

function baseCartesian(
  labels: string[],
  unit: string | undefined,
  showLegend: boolean,
  options?: ElementChartBuildOptions
): EChartsOption {
  return {
    animation: options?.animate ?? false,
    backgroundColor: 'transparent',
    color: [...(options?.colors ?? defaultColors)],
    grid: { left: 48, right: 16, top: showLegend ? 44 : 24, bottom: 32 },
    tooltip: { trigger: 'axis', confine: true },
    legend: showLegend ? { top: 4, itemGap: 14, itemWidth: 14, itemHeight: 10 } : { show: false },
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: unit ?? '', nameGap: 10 }
  }
}

export function buildElementBarOption(props: CartesianChartProps, options?: ElementChartBuildOptions): EChartsOption {
  const { labels, series, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  const stacked = Boolean(props.stacked)
  return {
    ...baseCartesian(labels, props.unit, showLegend, options),
    series: series.map((entry, idx) => ({
      type: 'bar',
      name: entry.name,
      data: entry.values,
      stack: stacked ? 'total' : undefined,
      barMaxWidth: 36,
      itemStyle: {
        borderRadius: !stacked || idx === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
      }
    }))
  }
}

export function buildElementLineOption(props: CartesianChartProps, options?: ElementChartBuildOptions): EChartsOption {
  const { labels, series, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  return {
    ...baseCartesian(labels, props.unit, showLegend, options),
    series: series.map(entry => ({
      type: 'line',
      name: entry.name,
      data: entry.values,
      smooth: Boolean(props.smooth),
      showSymbol: Boolean(props.points),
      symbolSize: 6
    }))
  }
}

export function buildElementAreaOption(props: CartesianChartProps, options?: ElementChartBuildOptions): EChartsOption {
  const { labels, series, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  return {
    ...baseCartesian(labels, props.unit, showLegend, options),
    series: series.map(entry => ({
      type: 'line',
      name: entry.name,
      data: entry.values,
      smooth: Boolean(props.smooth),
      stack: props.stacked ? 'total' : undefined,
      showSymbol: false,
      areaStyle: { opacity: 0.28 }
    }))
  }
}

export function buildElementPieOption(props: PieChartProps, options?: ElementChartBuildOptions): EChartsOption {
  const { items, showLegend } = normalizePieData(props.items, props.legend)
  const suffix = props.unit ? ` ${props.unit}` : ''
  return {
    animation: options?.animate ?? false,
    backgroundColor: 'transparent',
    color: [...(options?.colors ?? defaultColors)],
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: `{b}: {c}${suffix} ({d}%)`
    },
    legend: showLegend ? { top: 4, itemGap: 14, itemWidth: 14, itemHeight: 10 } : { show: false },
    series: [{
      type: 'pie',
      radius: props.donut ? ['46%', '72%'] : '70%',
      center: ['50%', showLegend ? '56%' : '50%'],
      itemStyle: { borderRadius: 4 },
      data: items.map(item => ({ name: item.label, value: item.value }))
    }]
  }
}

function createChartComponent<Props extends { title?: string; height?: number }>(
  name: string,
  canvas: ReturnType<typeof defineAsyncComponent>,
  build: (props: Props) => EChartsOption,
  autoresize: boolean
) {
  return defineComponent({
    name,
    inheritAttrs: false,
    props: {
      title: String,
      unit: String,
      labels: Array as PropType<readonly unknown[]>,
      series: Array as PropType<readonly Partial<{ name: string; values: number[] }>[]>,
      items: Array as PropType<readonly Partial<{ label: string; value: number }>[]>,
      stacked: Boolean,
      smooth: Boolean,
      points: Boolean,
      donut: Boolean,
      legend: { type: Boolean, default: undefined },
      height: { type: Number, default: 300 }
    },
    setup: props => () => h('figure', { class: 'imd-el-chart-card' }, [
      props.title ? h('figcaption', { class: 'imd-el-chart-title' }, props.title) : null,
      h(canvas, { option: build(props as unknown as Props), height: props.height, autoresize })
    ])
  })
}

export const presetElementPlusCharts = definePreset((options: ElementChartsOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const loadingLabel = options.labels?.loading ?? defaultChartLabels.loading
  const skeleton = createElementChartSkeleton(loadingLabel)
  const canvas = defineAsyncComponent({
    loader: () => import('./charts-view.ts'),
    loadingComponent: skeleton,
    delay: 0
  })
  const buildOpts: ElementChartBuildOptions = { animate: options.animate, colors: options.colors }
  const autoresize = options.autoresize ?? true
  const pendingSkeleton = (options.skeletons ?? true) ? skeleton : undefined

  const components = bindChartContracts({
    BarChart: {
      component: createChartComponent<CartesianChartProps>('ElementBarChart', canvas, p => buildElementBarOption(p, buildOpts), autoresize),
      skeleton: pendingSkeleton
    },
    LineChart: {
      component: createChartComponent<CartesianChartProps>('ElementLineChart', canvas, p => buildElementLineOption(p, buildOpts), autoresize),
      skeleton: pendingSkeleton
    },
    AreaChart: {
      component: createChartComponent<CartesianChartProps>('ElementAreaChart', canvas, p => buildElementAreaOption(p, buildOpts), autoresize),
      skeleton: pendingSkeleton
    },
    PieChart: {
      component: createChartComponent<PieChartProps>('ElementPieChart', canvas, p => buildElementPieOption(p, buildOpts), autoresize),
      skeleton: pendingSkeleton
    }
  })

  return scopePreset({
    name: '@intelligent-md/preset-element-plus/charts',
    components
  }, options)
})
