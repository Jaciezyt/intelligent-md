import { defineAsyncComponent, defineComponent, h, type PropType } from 'vue'
import {
  bindChartContracts,
  defaultChartLabels,
  normalizeCartesianData,
  normalizePieData,
  type CartesianChartProps,
  type ChartCategory,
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

const UChart = defineAsyncComponent(() => import('@nuxt/ui/components/Chart.vue'))

export type NuxtUIChartComponentName = ChartContractName

export type NuxtUIChartsOptions = PresetScopeOptions<NuxtUIChartComponentName> & {
  skeletons?: boolean
  animate?: boolean
  tooltip?: boolean
  colors?: readonly string[]
  labels?: Partial<ChartLabels>
}

export type NuxtChartBuildOptions = {
  animate?: boolean
  tooltip?: boolean
  colors?: readonly string[]
}

export type NuxtChartRenderProps = {
  type: 'bar' | 'line' | 'area' | 'donut'
  data: Record<string, string | number>[]
  index: '__x'
  categories: ChartCategory[]
  colors?: string[]
  stacked?: boolean
  curve?: 'linear' | 'monotone'
  points?: boolean
  legend: boolean
  tooltip: boolean
  yLabel?: string
  thickness?: number
  height: number
  transition: boolean
  ariaLabel?: string
}

export function createNuxtUIChartSkeleton(label = defaultChartLabels.loading) {
  return defineComponent({
    name: 'NuxtChartSkeleton',
    inheritAttrs: false,
    props: { height: Number },
    setup: props => () => h('div', {
      class: 'imd-nuxt-skel imd-nuxt-skel-chart',
      style: props.height ? { height: `${props.height}px` } : undefined,
      role: 'status',
      'aria-busy': 'true',
      'aria-label': label
    })
  })
}

export function buildNuxtCartesianChartProps(
  type: 'bar' | 'line' | 'area',
  props: CartesianChartProps,
  options?: NuxtChartBuildOptions
): NuxtChartRenderProps {
  const { rows, categories, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  return {
    type,
    data: rows,
    index: '__x',
    categories,
    ...(options?.colors?.length ? { colors: [...options.colors] } : {}),
    ...(type !== 'line' ? { stacked: Boolean(props.stacked) } : {}),
    ...(type !== 'bar' ? { curve: props.smooth ? 'monotone' : 'linear' } : {}),
    ...(type === 'line' ? { points: Boolean(props.points) } : {}),
    legend: showLegend,
    tooltip: options?.tooltip ?? true,
    yLabel: props.unit,
    height: props.height ?? 300,
    transition: options?.animate ?? false,
    ariaLabel: props.title
  }
}

export function buildNuxtPieChartProps(
  props: PieChartProps,
  options?: NuxtChartBuildOptions
): NuxtChartRenderProps {
  const { rows, showLegend } = normalizePieData(props.items, props.legend)
  return {
    type: 'donut',
    data: rows,
    index: '__x',
    categories: [{ key: 'value', label: props.unit || props.title || 'Value' }],
    ...(options?.colors?.length ? { colors: [...options.colors] } : {}),
    legend: showLegend,
    tooltip: options?.tooltip ?? true,
    // Nuxt UI UChart computes innerRadius = max(radius - thickness, 0).
    thickness: props.donut ? 28 : 9999,
    height: props.height ?? 300,
    transition: options?.animate ?? false,
    ariaLabel: props.title
  }
}

function createNuxtChartComponent<Props extends { title?: string }>(
  name: string,
  build: (props: Props) => NuxtChartRenderProps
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
    setup: props => () => h('figure', { class: 'imd-nuxt-chart-card' }, [
      props.title ? h('figcaption', { class: 'imd-nuxt-chart-title' }, props.title) : null,
      h(UChart, build(props as unknown as Props))
    ])
  })
}

export const presetNuxtUICharts = definePreset((options: NuxtUIChartsOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const loadingLabel = options.labels?.loading ?? defaultChartLabels.loading
  const skeleton = (options.skeletons ?? false) ? createNuxtUIChartSkeleton(loadingLabel) : undefined
  const buildOpts: NuxtChartBuildOptions = { animate: options.animate, tooltip: options.tooltip, colors: options.colors }

  const components = bindChartContracts({
    BarChart: {
      component: createNuxtChartComponent<CartesianChartProps>('NuxtBarChart', p => buildNuxtCartesianChartProps('bar', p, buildOpts)),
      skeleton
    },
    LineChart: {
      component: createNuxtChartComponent<CartesianChartProps>('NuxtLineChart', p => buildNuxtCartesianChartProps('line', p, buildOpts)),
      skeleton
    },
    AreaChart: {
      component: createNuxtChartComponent<CartesianChartProps>('NuxtAreaChart', p => buildNuxtCartesianChartProps('area', p, buildOpts)),
      skeleton
    },
    PieChart: {
      component: createNuxtChartComponent<PieChartProps>('NuxtPieChart', p => buildNuxtPieChartProps(p, buildOpts)),
      skeleton
    }
  })

  return scopePreset({
    name: '@intelligent-md/preset-nuxt-ui/charts',
    components
  }, options)
})
