import type { Shape } from '@intelligent-md/core'
import type { ExplicitRegistration, Registration } from '@intelligent-md/runtime'

const title = { type: 'string', maxLength: 64 } as const
const unit = { type: 'string', maxLength: 32 } as const
const labelText = { type: 'string', required: true, minLength: 1, maxLength: 64 } as const
const flag = { type: 'boolean', default: false } as const
const legend = { type: 'boolean' } as const
const height = { type: 'integer', min: 160, max: 640, default: 300 } as const

const labels = {
  type: 'array',
  required: true,
  items: labelText,
  minLength: 1,
  maxLength: 48
} as const

const series = {
  type: 'array',
  required: true,
  minLength: 1,
  maxLength: 8,
  items: {
    type: 'object',
    fields: {
      name: labelText,
      values: { type: 'array', required: true, items: { type: 'number' }, minLength: 1, maxLength: 48 }
    }
  }
} as const

const pieItems = {
  type: 'array',
  required: true,
  minLength: 1,
  maxLength: 16,
  items: {
    type: 'object',
    fields: {
      label: labelText,
      value: { type: 'number', required: true, min: 0 }
    }
  }
} as const

const cartesianPreview = { partial: true, require: ['labels', 'series.values'] } as const

// Portable bounded chart contracts shared across official chart extension presets.
export const chartContracts = {
  BarChart: {
    preview: cartesianPreview,
    contract: {
      content: 'none',
      props: { title, unit, labels, series, stacked: flag, legend, height }
    }
  },
  LineChart: {
    preview: cartesianPreview,
    contract: {
      content: 'none',
      props: { title, unit, labels, series, smooth: flag, points: flag, legend, height }
    }
  },
  AreaChart: {
    preview: cartesianPreview,
    contract: {
      content: 'none',
      props: { title, unit, labels, series, stacked: flag, smooth: flag, legend, height }
    }
  },
  PieChart: {
    preview: { partial: true, require: ['items'] },
    contract: {
      content: 'none',
      props: { title, unit, items: pieItems, donut: flag, legend, height }
    }
  }
} satisfies Record<string, Pick<ExplicitRegistration, 'contract' | 'preview'>>

export type ChartContractName = keyof typeof chartContracts

export type ChartSeries = {
  name: string
  values: number[]
}

export type PieSlice = {
  label: string
  value: number
}

export type CartesianChartProps = {
  title?: string
  unit?: string
  labels?: readonly unknown[]
  series?: readonly Partial<ChartSeries>[]
  stacked?: boolean
  smooth?: boolean
  points?: boolean
  legend?: boolean
  height?: number
}

export type PieChartProps = {
  title?: string
  unit?: string
  items?: readonly Partial<PieSlice>[]
  donut?: boolean
  legend?: boolean
  height?: number
}

export type ChartCategory = {
  key: string
  label: string
}

export type ChartRecord = {
  label: string
  series: string
  value: number
}

export type NormalizedCartesianData = {
  labels: string[]
  series: ChartSeries[]
  categories: ChartCategory[]
  rows: Record<string, string | number>[]
  records: ChartRecord[]
  showLegend: boolean
}

export type NormalizedPieData = {
  items: PieSlice[]
  rows: Array<{ __x: string; value: number }>
  showLegend: boolean
}

export type ChartLabels = {
  loading: string
}

export const defaultChartLabels: ChartLabels = {
  loading: 'Loading chart'
}

function cleanChartLabels(rawLabels: readonly unknown[] | undefined): string[] {
  const out: string[] = []
  for (const item of rawLabels ?? []) {
    if (typeof item === 'string' && item.length > 0) out.push(item)
  }
  return out
}

function cleanChartSeries(rawSeries: readonly Partial<ChartSeries>[] | undefined, maxLength: number): ChartSeries[] {
  const out: ChartSeries[] = []
  for (const entry of rawSeries ?? []) {
    if (!entry || typeof entry !== 'object') continue
    const name = typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : `Series ${out.length + 1}`
    const rawValues = Array.isArray(entry.values) ? entry.values : []
    const values = rawValues.slice(0, maxLength).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    if (values.length > 0) out.push({ name, values })
  }
  return out
}

export function normalizeCartesianData(
  rawLabels: readonly unknown[] | undefined,
  rawSeries: readonly Partial<ChartSeries>[] | undefined,
  explicitLegend?: boolean
): NormalizedCartesianData {
  const cleanLabels = cleanChartLabels(rawLabels)
  const cleanSeries = cleanChartSeries(rawSeries, cleanLabels.length)

  const categories: ChartCategory[] = cleanSeries.map((entry, idx) => ({
    key: 's' + idx,
    label: entry.name
  }))

  const rows: Record<string, string | number>[] = cleanLabels.map((label, idx) => {
    const row: Record<string, string | number> = { __x: label }
    for (let s = 0; s < cleanSeries.length; s++) {
      const value = cleanSeries[s].values[idx]
      if (value !== undefined) row['s' + s] = value
    }
    return row
  })

  const records: ChartRecord[] = []
  for (const entry of cleanSeries) {
    for (let i = 0; i < entry.values.length; i++) {
      records.push({ label: cleanLabels[i], series: entry.name, value: entry.values[i] })
    }
  }

  return {
    labels: cleanLabels,
    series: cleanSeries,
    categories,
    rows,
    records,
    showLegend: explicitLegend ?? cleanSeries.length > 1
  }
}

export function normalizePieData(
  rawItems: readonly Partial<PieSlice>[] | undefined,
  explicitLegend?: boolean
): NormalizedPieData {
  const items: PieSlice[] = []
  for (const entry of rawItems ?? []) {
    if (!entry || typeof entry !== 'object') continue
    if (typeof entry.label !== 'string' || !entry.label) continue
    if (typeof entry.value !== 'number' || !Number.isFinite(entry.value) || entry.value < 0) continue
    items.push({ label: entry.label, value: entry.value })
  }
  return {
    items,
    rows: items.map(item => ({ __x: item.label, value: item.value })),
    showLegend: explicitLegend ?? items.length > 1
  }
}

type Adapter = Pick<Registration, 'component' | 'skeleton' | 'props' | 'events' | 'encode' | 'decode'>
type ExtraProps = Partial<Record<ChartContractName, Record<string, Shape>>>

export function bindChartContracts<Name extends ChartContractName>(
  adapters: Partial<Record<Name, Adapter>>,
  extraProps: ExtraProps = {}
): Partial<Record<Name, ExplicitRegistration>> {
  const components: Partial<Record<Name, ExplicitRegistration>> = {}
  for (const name of Object.keys(adapters) as Name[]) {
    const adapter = adapters[name]
    if (!adapter) continue
    const spec: Pick<ExplicitRegistration, 'contract' | 'preview'> = chartContracts[name]
    components[name] = {
      ...adapter,
      ...spec,
      contract: { ...spec.contract, props: { ...spec.contract.props, ...extraProps[name] } }
    }
  }
  return components
}
