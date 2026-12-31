import type { OpenOptions } from '@intelligent-md/runtime'
import { createTag } from '../tag.ts'

type Format = OpenOptions['format']

export const samples = [
  ['四类图表全景对比', '展示柱状图、折线图、面积图与环形图的跨库互通文档', 'overview'],
  ['分组与堆叠柱状图', '对比分组柱状图与堆叠柱状图效果', 'bar'],
  ['平滑折线与面积图', '对比带数据点的平滑折线图与堆叠面积图', 'trend'],
  ['环形图与饼图', '对比环形图与实心饼图展示占比', 'pie'],
  ['流式增量图表', '点击流式回放观察图表骨架占位与渐进渲染', 'stream']
] as const

const quarters = ['Q1', 'Q2', 'Q3', 'Q4']
const months = ['1月', '2月', '3月', '4月', '5月', '6月']
const traffic = [
  { name: '桌面端', values: [120, 155, 188, 224] },
  { name: '移动端', values: [86, 118, 152, 196] }
]
const latency = [
  { name: 'P50', values: [14, 13, 12, 11, 11, 10] },
  { name: 'P95', values: [34, 31, 29, 26, 24, 22] }
]
const slices = [
  { label: '自然搜索', value: 52 },
  { label: '社区推荐', value: 31 },
  { label: '直接访问', value: 17 }
]

const builders: Record<string, (tag: ReturnType<typeof createTag>) => string> = {
  overview: tag => [
    '## 同一份图表文档，三套引擎无缝切换',
    '点击上方切换 **Element Plus（ECharts）**、**Ant Design Charts** 与 **Nuxt UI（TanStack Charts）**，编辑左侧源码也会在切换后自动保留。',
    tag('BarChart', { title: '季度流量（堆叠）', unit: 'k', labels: quarters, series: traffic, stacked: true, height: 270 }),
    tag('LineChart', { title: '接口延迟优化趋势', unit: 'ms', labels: months, series: latency, smooth: true, points: true, height: 270 }),
    tag('AreaChart', { title: '累计吞吐面积图', unit: 'k', labels: quarters, series: traffic, stacked: true, smooth: true, height: 250 }),
    tag('PieChart', { title: '流量来源占比', unit: '%', items: slices, donut: true, height: 260 })
  ].join('\n\n'),

  bar: tag => [
    '## 分组柱状图与堆叠柱状图',
    tag('BarChart', { title: '分组对比（stacked=false）', unit: 'k', labels: quarters, series: traffic, stacked: false, height: 280 }),
    tag('BarChart', { title: '堆叠汇总（stacked=true）', unit: 'k', labels: quarters, series: traffic, stacked: true, height: 280 })
  ].join('\n\n'),

  trend: tag => [
    '## 平滑折线图与堆叠面积图',
    tag('LineChart', { title: '延迟分位变化（带节点）', unit: 'ms', labels: months, series: latency, smooth: true, points: true, height: 280 }),
    tag('AreaChart', { title: '多端访问面积堆叠', unit: 'k', labels: quarters, series: traffic, stacked: true, smooth: true, height: 280 })
  ].join('\n\n'),

  pie: tag => [
    '## 环形图与实心饼图',
    tag('PieChart', { title: '来源渠道占比（环形图）', unit: '%', items: slices, donut: true, height: 280 }),
    tag('PieChart', { title: '来源渠道占比（实心饼图）', unit: '%', items: slices, donut: false, height: 260 })
  ].join('\n\n'),

  stream: tag => [
    '## 流式增量渲染与骨架占位',
    '点击「流式回放」，查看在 `labels` 和 `series.values` 尚未完整到达前的等高骨架占位，以及数据到达后的即时绘制。',
    tag('BarChart', { title: '实时季度趋势', unit: 'k', labels: quarters, series: traffic, stacked: true, height: 260 }),
    tag('PieChart', { title: '实时渠道占比', unit: '%', items: slices, donut: true, height: 260 })
  ].join('\n\n')
}

export function example(index: number, format: Format): string {
  const slug = samples[index]?.[2] ?? samples[0][2]
  return builders[slug](createTag(format))
}
