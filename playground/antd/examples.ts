import type { OpenOptions } from '@intelligent-md/runtime'
import { createTag } from '../tag.ts'

type Format = OpenOptions['format']

export const samples = [
  ['阅读计划', '帮我整理本周阅读计划，带进度滑块和状态开关', 'reading'],
  ['Ant Design Charts 图表', '用柱状图、折线图、面积图和环形图对比季度数据', 'charts'],
  ['业务指标面板', '生成包含指标卡、环形进度和柱状图的周报面板', 'dashboard'],
  ['项目里程碑与评分', '用时间线展示发布里程碑，并附带体验评分表', 'timeline'],
  ['相册灯箱画廊', '用网格和可放大预览的相册展示航站楼和飞机图片', 'gallery'],
  ['二次函数图', '画 y=ax² 的交互函数图，可以调系数 a', 'quadratic'],
  ['响应式布局', '展示 Stack、Row、Grid、Box 与 Spacer 响应式布局', 'layout'],
  ['流式骨架预览', '展示流式输出时的 Ant Design 骨架屏与渐进预览', 'stream'],
  ['局部容错', '演示单个组件属性越界时不影响其他组件和正文', 'recovery'],
  ['博客移植', '演示标准 MDX/MDC 博客导出、Ant Design 表格与任务列表', 'blog']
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
    '拖动滑块、微调数字或切换下方控件，Ant Design 组件之间自动共享状态。',
    tag('Card', { title: '进度与提醒' }, [
      tag('Badge', { tone: 'success', variant: 'outline' }, '进行中'),
      tag('Alert', { title: '每日目标', tone: 'info' }, '坚持阅读 **30 分钟**，完成后记录笔记。'),
      tag('ProgressBar', { label: '已完成', bind: 'reading', value: 65 }),
      tag('Meter', { label: '本周配额', bind: 'reading' }),
      tag('Slider', { label: '调整进度', bind: 'reading' }),
      tag('NumberField', { label: '精确微调', bind: 'reading', step: 5 }),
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
      tag('Checkbox', { bind: 'reminder' }, '同步推送到邮件'),
      tag('Toggle', { bind: 'reminder' }, '提醒开关'),
      tag('TextField', { label: '读书笔记', placeholder: '写下一句摘录…', multiline: true, bind: 'note' }),
      tag('Button', { variant: 'primary' }, '保存进度')
    ].join('\n\n'))
  ].join('\n\n'),

  charts: tag => [
    '## Ant Design Charts 数据洞察',
    '以下四类图表均通过 `@intelligent-md/preset-ant-design/charts`（底层 `@ant-design/charts` / AntV G2）渲染，并随明暗主题自动切换。',
    tag('BarChart', { title: '季度访问量（堆叠）', unit: 'k', labels: chartLabels, series: trafficSeries, stacked: true, height: 280 }),
    tag('LineChart', { title: '多端增长趋势', unit: 'k', labels: chartLabels, series: trafficSeries, smooth: true, points: true, height: 280 }),
    tag('AreaChart', { title: '累计流量面积图', unit: 'k', labels: chartLabels, series: trafficSeries, stacked: true, smooth: true, height: 260 }),
    tag('PieChart', { title: '来源渠道占比', unit: '%', items: channelSlices, donut: true, height: 280 })
  ].join('\n\n'),

  dashboard: tag => [
    '## Q4 产品运行周报',
    tag('Grid', { columns: 3, gap: 'md' }, [
      tag('Card', { variant: 'outlined', size: 'small' }, tag('Statistic', { title: '日活用户', value: 48260, suffix: '人', tone: 'primary' })),
      tag('Card', { variant: 'outlined', size: 'small' }, tag('Statistic', { title: 'P95 延迟', value: 18.4, precision: 1, suffix: 'ms', tone: 'success' })),
      tag('Card', { variant: 'outlined', size: 'small' }, tag('Statistic', { title: '错误率', value: 0.12, precision: 2, suffix: '%', tone: 'warning' }))
    ].join('\n\n')),
    tag('Grid', { columns: 2, gap: 'md' }, [
      tag('Card', { title: '发布完成度' }, [
        tag('ProgressBar', { label: '版本验收', value: 84, variant: 'circle', status: 'active' }),
        tag('Alert', { title: '状态正常', tone: 'success' }, '所有核心链路已完成压测。')
      ].join('\n\n')),
      tag('BarChart', { title: '各端流量对比', unit: 'k', labels: chartLabels, series: trafficSeries, height: 240 })
    ].join('\n\n'))
  ].join('\n\n'),

  timeline: tag => [
    '## 发布里程碑与评分',
    tag('Card', { title: '版本推进记录' }, [
      tag('Timeline', {}, [
        tag('TimelineItem', { timestamp: '09:00', tone: 'success', hollow: true }, '完成契约校验与核心单测'),
        tag('TimelineItem', { timestamp: '11:30', tone: 'primary' }, '接入 Ant Design Charts 与明暗主题'),
        tag('TimelineItem', { timestamp: '15:00', tone: 'info' }, '准备灰度发布与监控巡检')
      ].join('\n\n')),
      tag('Divider', {}),
      tag('Rate', { label: '本次发布体验评分', bind: 'score', value: 5, showScore: true }),
      tag('TextField', { label: '改进建议', placeholder: '输入反馈意见…', bind: 'feedback' })
    ].join('\n\n'))
  ].join('\n\n'),

  gallery: tag => [
    '## 航站楼与机翼细节画廊',
    '点击任意图片即可打开 Ant Design `Image.PreviewGroup` 灯箱查看多图。',
    tag('Grid', { columns: 2, gap: 'md' }, [
      tag('Image', { src: 'plan', alt: 'T3 分区图', fit: 'cover', previewSrcList: ['plan', 'aerial', 'terminal'], initialIndex: 0 }),
      tag('Image', { src: 'aerial', alt: 'T3 航站楼航拍', fit: 'cover', previewSrcList: ['plan', 'aerial', 'terminal'], initialIndex: 1 }),
      tag('Image', { src: 'wing400', alt: '747-400 翼梢小翼', fit: 'cover', previewSrcList: ['wing400', 'wing8'], initialIndex: 0 }),
      tag('Image', { src: 'wing8', alt: '747-8 翼尖与机身', fit: 'cover', previewSrcList: ['wing400', 'wing8'], initialIndex: 1 })
    ].join('\n\n'))
  ].join('\n\n'),

  quadratic: tag => [
    '## 探索二次函数 $y = ax^2 + c$',
    '通过 Ant Design 预设的私有 `ui` 控件（`Slider`、`InputNumber`、`Button`），开箱驱动 `@intelligent-md/function-plot/react`。',
    tag('FunctionPlot', {
      title: '二次函数参数调节',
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
    }),
    '当 $a>0$ 时开口向上，$c$ 控制抛物线沿 $y$ 轴平移。'
  ].join('\n\n'),

  layout: tag => [
    '## 内置响应式布局',
    tag('Stack', { gap: 'md' }, [
      tag('Row', { gap: 'sm', align: 'center', wrap: true }, [
        tag('Badge', { tone: 'primary' }, 'Ant Design 6'),
        tag('Badge', { tone: 'success', variant: 'outline' }, 'React 19'),
        tag('Spacer', {}),
        tag('Button', { variant: 'ghost' }, '了解更多')
      ].join('\n\n')),
      tag('Grid', { columns: 2, gap: 'md' }, [
        tag('Box', { padding: 'md', border: true }, '左侧容器内容，窄屏自动单列堆叠。'),
        tag('Box', { padding: 'md', border: true }, '右侧容器内容，零侵入复用内置布局契约。')
      ].join('\n\n'))
    ].join('\n\n'))
  ].join('\n\n'),

  stream: tag => [
    '## 流式骨架与渐进渲染',
    '点击右上角「流式回放」，观察输入控件、指标卡与柱状图在流式到达时的骨架占位与平滑切换。',
    tag('Card', { title: '实时数据面板' }, [
      tag('Statistic', { title: '在线节点', value: 64, tone: 'primary' }),
      tag('ProgressBar', { label: '同步进度', bind: 'sync', value: 78 }),
      tag('Slider', { label: '调整阈值', bind: 'sync' }),
      tag('BarChart', { title: '吞吐趋势', unit: 'k', labels: chartLabels, series: trafficSeries, height: 240 })
    ].join('\n\n'))
  ].join('\n\n'),

  recovery: tag => [
    '## 单节点局部容错',
    '下方 `ProgressBar` 传入了越界值 **140**，异常被隔离在单个节点内；将源码里的 `140` 改为 `60`，诊断会立即清除。',
    tag('Slider', { label: '任务进度', bind: 'task', value: 60 }),
    tag('ProgressBar', { label: '已完成', bind: 'task', value: 140 }),
    tag('Meter', { label: '已用配额', bind: 'task' })
  ].join('\n\n'),

  blog: tag => [
    '---\ntitle: Ant Design 交互博客导出\ndate: 2026-12-31\ntags:\n  - antd\n  - mdx\n---',
    '## 原生 Markdown 路由与博客导出',
    '下方表格自动路由到 Ant Design `Table`，任务列表使用 `Checkbox`，点击「导出博客」即可生成标准 `.mdx` / `.mdc`。',
    '---',
    '| 元素 | Ant Design 映射 | 博客移植 |\n| :--- | :--- | ---: |\n| **表格** | `Table`（保留富文本） | `100%` |\n| **任务列表** | `Checkbox` | `100%` |\n| **图表** | `@ant-design/charts` | `100%` |',
    '- [x] 支持 `createMDXBlog({ presets: [presetAntDesign(), presetAntDesignCharts()] })`\n- [ ] 导出前可自由拖动下方滑块固化状态',
    tag('Card', { title: '可固化交互状态' }, [
      tag('ProgressBar', { label: '阅读进度', bind: 'postProgress', value: 72 }),
      tag('Slider', { label: '拖动再导出', bind: 'postProgress' })
    ].join('\n\n'))
  ].join('\n\n')
}

export function example(index: number, format: Format): string {
  const slug = samples[index]?.[2] ?? samples[0][2]
  return builders[slug](createTag(format))
}
