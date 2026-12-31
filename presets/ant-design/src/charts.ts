import { createElement as h, lazy, Suspense, type CSSProperties } from 'react'
import { Skeleton, theme } from 'antd'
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
import type { AntChartKind, AntChartThemeMode } from './charts-view.ts'

export type AntDesignChartComponentName = ChartContractName

export type AntDesignChartsOptions = PresetScopeOptions<AntDesignChartComponentName> & {
  skeletons?: boolean
  animate?: boolean
  theme?: AntChartThemeMode
  labels?: Partial<ChartLabels>
}

export type AntChartBuildOptions = {
  animate?: boolean
}

const LazyAntChartCanvas = lazy(() => import('./charts-view.ts'))

export function createAntDesignChartSkeleton(label = defaultChartLabels.loading) {
  return function AntChartSkeleton({ height = 300 }: { height?: number }) {
    return h('div', {
      className: 'imd-antd-skel-chart',
      role: 'status',
      'aria-busy': 'true',
      'aria-label': label
    }, h(Skeleton.Input, { active: true, block: true, style: { height } }))
  }
}

function commonConfig(height: number | undefined, showLegend: boolean, unit: string | undefined, options?: AntChartBuildOptions) {
  return {
    autoFit: true,
    height: height ?? 300,
    animate: options?.animate ? undefined : false,
    legend: showLegend ? { color: { position: 'top' } } : false,
    axis: {
      x: { title: false },
      y: unit ? { title: unit } : { title: false }
    }
  }
}

export function buildAntColumnConfig(props: CartesianChartProps, options?: AntChartBuildOptions): Record<string, unknown> {
  const { series, records, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  const stacked = Boolean(props.stacked)
  const grouped = !stacked && series.length > 1
  return {
    ...commonConfig(props.height, showLegend, props.unit, options),
    data: records,
    xField: 'label',
    yField: 'value',
    colorField: 'series',
    ...(stacked ? { stack: true } : {}),
    ...(grouped ? { group: true } : {})
  }
}

export function buildAntLineConfig(props: CartesianChartProps, options?: AntChartBuildOptions): Record<string, unknown> {
  const { records, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  return {
    ...commonConfig(props.height, showLegend, props.unit, options),
    data: records,
    xField: 'label',
    yField: 'value',
    colorField: 'series',
    ...(props.smooth ? { shapeField: 'smooth' } : {}),
    ...(props.points ? { point: { shapeField: 'circle', sizeField: 3 } } : {})
  }
}

export function buildAntAreaConfig(props: CartesianChartProps, options?: AntChartBuildOptions): Record<string, unknown> {
  const { records, showLegend } = normalizeCartesianData(props.labels, props.series, props.legend)
  return {
    ...commonConfig(props.height, showLegend, props.unit, options),
    data: records,
    xField: 'label',
    yField: 'value',
    colorField: 'series',
    ...(props.stacked ? { stack: true } : {}),
    ...(props.smooth ? { shapeField: 'smooth' } : {}),
    style: { fillOpacity: 0.32 }
  }
}

export function buildAntPieConfig(props: PieChartProps, options?: AntChartBuildOptions): Record<string, unknown> {
  const { items, showLegend } = normalizePieData(props.items, props.legend)
  return {
    autoFit: true,
    height: props.height ?? 300,
    animate: options?.animate ? undefined : false,
    data: items,
    angleField: 'value',
    colorField: 'label',
    radius: 0.8,
    innerRadius: props.donut ? 0.6 : 0,
    legend: showLegend ? { color: { position: 'top' } } : false
  }
}

function createAntChartView<Props extends { title?: string; height?: number }>(
  kind: AntChartKind,
  build: (props: Props) => Record<string, unknown>,
  themeMode: AntChartThemeMode,
  fallbackView: (props: { height?: number }) => ReturnType<typeof h>
) {
  return function AntChartView(props: Props) {
    const { token } = theme.useToken()
    const style = {
      '--imd-antd-chart-border': token.colorBorderSecondary,
      '--imd-antd-chart-bg': token.colorBgContainer,
      '--imd-antd-chart-title': token.colorText,
      '--imd-antd-chart-radius': `${token.borderRadiusLG}px`
    } as CSSProperties
    return h('figure', { className: 'imd-antd-chart-card', style },
      props.title ? h('figcaption', { className: 'imd-antd-chart-title' }, props.title) : null,
      h('div', { className: 'imd-antd-chart' },
        h(Suspense, { fallback: h(fallbackView, { height: props.height }) },
          h(LazyAntChartCanvas, { kind, config: build(props), themeMode }))))
  }
}

export const presetAntDesignCharts = definePreset((options: AntDesignChartsOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const loadingLabel = options.labels?.loading ?? defaultChartLabels.loading
  const skeleton = createAntDesignChartSkeleton(loadingLabel)
  const buildOpts: AntChartBuildOptions = { animate: options.animate }
  const themeMode: AntChartThemeMode = options.theme ?? 'auto'
  const pendingSkeleton = (options.skeletons ?? false) ? skeleton : undefined

  const components = bindChartContracts({
    BarChart: {
      component: createAntChartView<CartesianChartProps>('bar', p => buildAntColumnConfig(p, buildOpts), themeMode, skeleton),
      skeleton: pendingSkeleton
    },
    LineChart: {
      component: createAntChartView<CartesianChartProps>('line', p => buildAntLineConfig(p, buildOpts), themeMode, skeleton),
      skeleton: pendingSkeleton
    },
    AreaChart: {
      component: createAntChartView<CartesianChartProps>('area', p => buildAntAreaConfig(p, buildOpts), themeMode, skeleton),
      skeleton: pendingSkeleton
    },
    PieChart: {
      component: createAntChartView<PieChartProps>('pie', p => buildAntPieConfig(p, buildOpts), themeMode, skeleton),
      skeleton: pendingSkeleton
    }
  })

  return scopePreset({
    name: '@intelligent-md/preset-ant-design/charts',
    components
  }, options)
})
