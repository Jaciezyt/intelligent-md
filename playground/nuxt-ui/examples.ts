import type { OpenOptions } from '@intelligent-md/runtime'
import { createTag } from '../tag.ts'

type Format = OpenOptions['format']

export const samples = [
  ['阅读计划', '帮我整理本周阅读计划，带进度滑块、选择器和开关', 'reading'],
  ['TanStack Charts 图表', '用柱状图、折线图、面积图和环形图对比季度数据', 'charts'],
  ['时间线与评分', '用时间线展示发布进度，并附带星级评分', 'timeline'],
  ['组合面板与布局', '用内置 Grid 和 Stack 组合提示、标签和图表', 'dashboard'],
  ['二次函数图', '画 y=ax² 的交互函数图，可以调系数 a', 'quadratic'],
  ['原生 Markdown 表格', '演示 Nuxt UI 表格卡片、图片和任务列表', 'table'],
  ['流式骨架预览', '展示流式输出时的 Nuxt UI 骨架占位', 'stream'],
  ['局部容错', '演示单个组件属性越界时不影响其他组件和正文', 'recovery'],
  ['博客移植', '演示标准 MDC/MDX 博客导出与 Nuxt Content 移植', 'blog']
] as const

const chartLabels = ['Q1', 'Q2', 'Q3', 'Q4']
const trafficSeries = [
  { name: '桌面端', values: [120, 155, 188, 224] },
  { name: '移动端', values: [86, 118, 152, 196] }
]
const channelSlices = [
  { label: '自然搜索', value: 52 },
  { label: '社区推荐', value: 31 },
  { label: '直接访问', value: 17 }
]

const builders: Record<string, (tag: ReturnType<typeof createTag>) => string> = {
  reading: tag => [
    '## 本周阅读计划',
    '拖动滑块、微调数字或切换 `UToggle` / `USwitch` / `UCheckbox`，所有绑定同一 `bind` 键的 Nuxt UI 控件实时同步。',
    tag('Card', { title: '进度与提醒' }, [
      tag('Badge', { tone: 'success', variant: 'outline' }, '进行中'),
      tag('Alert', { title: '每日目标', tone: 'info' }, '每天阅读 **30 分钟**，完成后勾选任务。'),
      tag('ProgressBar', { label: '已完成', bind: 'reading', value: 65 }),
      tag('Meter', { label: '书架空间占用', bind: 'reading' }),
      tag('Slider', { label: '调整进度', bind: 'reading' }),
      tag('NumberField', { label: '微调数值', bind: 'reading', step: 5 }),
      tag('Divider', {}),
      tag('Select', {
        label: '阅读时段',
        placeholder: '选择时段',
        bind: 'period',
        options: [
          { label: '清晨（07:00）', value: 'am' },
          { label: '午休（13:00）', value: 'noon' },
          { label: '晚间（21:00）', value: 'pm' }
        ]
      }),
      tag('Switch', { bind: 'reminder', checked: true }, '开启每日提醒'),
      tag('Checkbox', { bind: 'reminder' }, '接收摘要通知'),
      tag('Toggle', { bind: 'reminder' }, '阅读提醒'),
      tag('TextField', { label: '摘录备注', placeholder: '记录灵感…', multiline: true, bind: 'note' }),
      tag('Button', { variant: 'primary' }, '保存计划')
    ].join('\n\n'))
  ].join('\n\n'),

  charts: tag => [
    '## Nuxt UI `UChart`（TanStack Charts）',
    '以下图表由 `@intelligent-md/preset-nuxt-ui/charts` 驱动，底层直接复用 Nuxt UI v4 内置 `<UChart>` 与 `@tanstack/charts` SVG 渲染，原生支持 `--ui-chart-*` 明暗主题。',
    tag('BarChart', { title: '季度访问量（堆叠）', unit: 'k', labels: chartLabels, series: trafficSeries, stacked: true, height: 280 }),
    tag('LineChart', { title: '多端增长趋势', unit: 'k', labels: chartLabels, series: trafficSeries, smooth: true, points: true, height: 280 }),
    tag('AreaChart', { title: '累计流量面积图', unit: 'k', labels: chartLabels, series: trafficSeries, stacked: true, smooth: true, height: 260 }),
    tag('PieChart', { title: '来源渠道占比（环形）', unit: '%', items: channelSlices, donut: true, height: 260 }),
    tag('PieChart', { title: '来源渠道分布（饼图）', unit: '%', items: channelSlices, donut: false, height: 240 })
  ].join('\n\n'),

  timeline: tag => [
    '## 发布时间线与星级评分',
    tag('Card', { title: '版本发布记录' }, [
      tag('Timeline', {}, [
        tag('TimelineItem', { timestamp: '09:00', tone: 'success', hollow: true }, '完成 Nuxt UI v4 契约封装'),
        tag('TimelineItem', { timestamp: '11:30', tone: 'primary' }, '接入原生 `UToggle` 与 `UInputRating`'),
        tag('TimelineItem', { timestamp: '14:00', tone: 'info' }, '集成 `<UChart>`（TanStack Charts）')
      ].join('\n\n')),
      tag('Divider', {}),
      tag('Rate', { label: '整体体验评分', bind: 'stars', value: 4, showScore: true }),
      tag('TextField', { label: '补充说明', placeholder: '写下你的体验建议…', bind: 'comment' })
    ].join('\n\n'))
  ].join('\n\n'),

  dashboard: tag => [
    '## 组合面板与内置布局',
    tag('Stack', { gap: 'md' }, [
      tag('Row', { gap: 'sm', align: 'center', wrap: true }, [
        tag('Badge', { tone: 'primary' }, 'Nuxt UI 4'),
        tag('Badge', { tone: 'success', variant: 'outline' }, 'TanStack Charts'),
        tag('Spacer', {}),
        tag('Button', { variant: 'ghost' }, '查看详情')
      ].join('\n\n')),
      tag('Alert', { title: '运行平稳', tone: 'success' }, '所有节点响应正常，支持浅色与深色模式无缝切换。'),
      tag('Grid', { columns: 2, gap: 'md' }, [
        tag('BarChart', { title: '季度对比', unit: 'k', labels: chartLabels, series: trafficSeries, height: 240 }),
        tag('PieChart', { title: '渠道分布', unit: '%', items: channelSlices, donut: true, height: 240 })
      ].join('\n\n'))
    ].join('\n\n'))
  ].join('\n\n'),

  quadratic: tag => [
    '## 探索二次函数 $y = ax^2 + c$',
    '通过 Nuxt UI 预设的私有 `ui` 控件（`USlider`、`UInputNumber`、`UButton`）驱动 `@intelligent-md/function-plot`，SVG 曲线色板自动绑定 `--ui-chart-1..5`。',
    tag('FunctionPlot', {
      title: '抛物线开口与平移',
      xMin: -4,
      xMax: 4,
      yMin: -10,
      yMax: 12,
      cursor: 2,
      parameters: [
        { name: 'a', min: -3, max: 3, value: 1, step: 0.25 },
        { name: 'c', min: -5, max: 5, value: 0, step: 0.5 }
      ],
      curves: [{ expression: 'a*x^2 + c', label: '$y=ax^2+c$' }]
    })
  ].join('\n\n'),

  table: tag => [
    '## 原生 Markdown 表格与任务列表',
    '原生 GFM 表格自动包在 Nuxt UI `UCard` 中并保留单元格加粗、行内代码与列对齐；任务列表自动路由到 `UCheckbox`。',
    '---',
    '| 能力 | 实现组件 | 对齐数值 |\n| :--- | :--- | ---: |\n| **切换按钮** | `UToggle` | `100%` |\n| **星级评分** | `UInputRating` | `100%` |\n| **图表引擎** | `UChart` (`@tanstack/charts`) | `100%` |',
    '- [x] 支持纯 Node 环境导出 Prompt 契约\n- [x] 支持浅色 / 深色 `--ui-*` 语义变量\n- [ ] 尝试编辑左侧表格观察实时更新',
    tag('Badge', { tone: 'info' }, '支持 MDX 与 Nuxt MDC 双格式')
  ].join('\n\n'),

  stream: tag => [
    '## 流式骨架与渐进渲染',
    '点击右上角「流式回放」，观察 Nuxt UI 令牌骨架屏与渐进式图表的平滑加载效果。',
    tag('Card', { title: '实时监控流' }, [
      tag('ProgressBar', { label: '集群同步', bind: 'sync', value: 82 }),
      tag('Slider', { label: '告警阈值', bind: 'sync' }),
      tag('LineChart', { title: '吞吐曲线', unit: 'k', labels: chartLabels, series: trafficSeries, smooth: true, height: 240 })
    ].join('\n\n'))
  ].join('\n\n'),

  recovery: tag => [
    '## 单节点局部容错',
    '下方 `ProgressBar` 传入了越界值 **135**，故障仅隔离在该节点内部；把左侧 `135` 改为 `55` 即可立即恢复。',
    tag('Slider', { label: '任务进度', bind: 'task', value: 55 }),
    tag('ProgressBar', { label: '已完成', bind: 'task', value: 135 }),
    tag('Meter', { label: '资源配额', bind: 'task' })
  ].join('\n\n'),

  blog: tag => [
    '---\ntitle: Nuxt UI 交互博客导出\ndate: 2026-12-31\ntags:\n  - nuxt-ui\n  - mdc\n---',
    '## 原生 MDC 导出与 Nuxt Content 无缝移植',
    '切换到 MDC 并点击「导出博客」，可直接导出符合 `@nuxtjs/mdc` 规范的标准文章，搭配 `createMDCBlog({ presets: [presetNuxtUI(), presetNuxtUICharts()] })` 开箱即用。',
    '---',
    '| 格式 | 适配层 | 特性 |\n| :--- | :--- | ---: |\n| **MDC** | `createMDCBlog` | `Nuxt Content` |\n| **MDX** | `createMDXBlog` | `React 生态` |',
    tag('Card', { title: '可固化互动状态' }, [
      tag('ProgressBar', { label: '阅读进度', bind: 'blogRead', value: 70 }),
      tag('Slider', { label: '拖动后导出', bind: 'blogRead' })
    ].join('\n\n'))
  ].join('\n\n')
}

export function example(index: number, format: Format): string {
  const slug = samples[index]?.[2] ?? samples[0][2]
  return builders[slug](createTag(format))
}
