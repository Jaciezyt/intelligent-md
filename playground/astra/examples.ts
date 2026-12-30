import { createTag } from '../tag.ts'
import { feedbackDevice } from '../shared/topics.ts'

export const topics = [
  ['阅读计划', '做一份阅读计划，用滑块更新阅读进度，列出今天的任务。', 'reading'],
  ['发布准备', '用示例数据展示发布准备度，列出上线检查项。', 'dashboard'],
  ['体验反馈', '设计一份体验反馈问卷，包含评分、建议和回访选项。', 'feedback'],
  ['杭州行程', '安排杭州一日游，列出西湖沿途停靠点和出行清单。', 'tour'],
  ['二次函数', '画出二次函数 y=ax²，用滑块调节系数 a，解释开口方向和宽度。', 'quadratic'],
  ['函数对比', '把正弦和余弦画在同一张图上，比较它们的周期和相位。', 'functions']
] as const

const documents = [
  ['卡片布局', '对比两条西湖路线', 'layout'],
  ['流式行程', '流式回放杭州行程', 'stream'],
  ['局部容错', '修改错误属性，恢复进度显示', 'recovery'],
  ['博客移植', 'Frontmatter、原生表格与分割线直通 AstraFoundry 并一键导出 MDX/MDC', 'blog']
] as const

export const samples = [...topics, ...documents] as const

function plotExample(tag: ReturnType<typeof createTag>, kind: 'quadratic' | 'functions') {
  if (kind === 'quadratic') {
    return [
      '## 二次函数 $y=ax^2$',
      '拖动滑块或输入系数 $a$。在图上移动或点按，查看对应的函数值。',
      tag('FunctionPlot', {
        title: '开口方向与宽度',
        xMin: -4,
        xMax: 4,
        yMin: -13,
        yMax: 13,
        cursor: 2,
        parameters: [{ name: 'a', min: -3, max: 3, value: 1, step: 0.25 }],
        curves: [{ expression: 'a*x^2', label: '$y=ax^2$' }]
      }),
      '当 $a>0$ 时开口向上，$a<0$ 时开口向下。$|a|$ 越大，开口越窄。$a=0$ 时，图像与横轴重合。'
    ].join('\n\n')
  }
  return [
    '## 正弦与余弦',
    '在图上移动取点，比较同一个 $x$ 对应的两个函数值。',
    tag('FunctionPlot', {
      title: '同一坐标系中的两条曲线',
      xMin: -6.5,
      xMax: 6.5,
      yMin: -1.35,
      yMax: 1.35,
      curves: [{ expression: 'sin(x)', label: '$y=\\sin x$' }, { expression: 'cos(x)', label: '$y=\\cos x$' }]
    }),
    '两条曲线的周期都是 $2\\pi$。将正弦曲线向左平移 $\\frac{\\pi}{2}$，就能与余弦曲线重合。'
  ].join('\n\n')
}

function feedbackFields(tag: ReturnType<typeof createTag>) {
  return [
    '整体评分（1–5 分）',
    tag('NumberField', { label: '整体评分', min: 1, max: 5, value: 4 }),
    tag('Select', feedbackDevice),
    tag('TextField', { label: '称呼', placeholder: '怎么称呼你？' }),
    tag('TextField', { label: '建议', placeholder: '哪一步还可以改进？', multiline: true }),
    tag('Switch', {}, '愿意参加后续访谈')
  ]
}

export function example(index: number, format: 'mdx' | 'mdc') {
  const tag = createTag(format)
  const card = (title: string, items: string[]) => tag('Card', { title }, items.join('\n'))
  const task = (label: string, checked = false) => tag('Checkbox', checked ? { checked } : {}, label)
  const kind = samples[index][2]
  switch (kind) {
    case 'reading': return [
      '## 本周阅读计划',
      '每天读 **30 分钟**，周日读完《小王子》。拖动滑块，记录读到哪里。',
      card('阅读进度', [
        tag('ProgressBar', { label: '已读', bind: 'reading', value: 65, tone: 'result' }),
        tag('Slider', { label: '阅读进度', bind: 'reading' }),
        tag('SetValueButton', { bind: 'reading', target: 100 }, '标为读完')
      ]),
      '### 今日任务',
      task('读完第十五章', true),
      task('摘录一句喜欢的对话'),
      task('写下今天的阅读感想')
    ].join('\n\n')
    case 'dashboard': return [
      '## 发布准备度',
      tag('Badge', { tone: 'info' }, '周五上线 · 示例数据'),
      card('前端渲染', [
        tag('ProgressBar', { label: '测试覆盖', value: 96 }),
        tag('ProgressBar', { label: '双格式回归', value: 100 }),
        tag('Divider', {}),
        task('确认桌面端渲染', true), task('复核移动端交互')
      ]),
      tag('Alert', { title: '上线前检查', tone: 'info' }, '请在窄屏设备上验证输入框和滑块。')
    ].join('\n\n')
    case 'feedback': return [
      '## 这次体验怎么样？',
      card('体验反馈', feedbackFields(tag)),
      tag('Alert', { tone: 'info' }, '填写内容只保留在当前预览中。')
    ].join('\n\n')
    case 'quadratic': case 'functions': return plotExample(tag, kind)
    case 'layout': return [
      '## 西湖漫游',
      card('北线 · 约 2.4 km', [
        tag('Badge', { tone: 'success' }, '适合散步'), '从断桥出发，沿白堤向西到孤山。', tag('Toggle', {}, '收藏北线')
      ]),
      tag('Divider', {}),
      tag('Card', { title: '西线 · 约 1.6 km', emphasis: 'quiet' }, [
        '从岳湖出发，沿湖前往曲院风荷。', tag('Toggle', {}, '收藏西线')
      ].join('\n'))
    ].join('\n\n')
    case 'blog': return [
      '---\ntitle: 交互式技术博客样例\ndate: 2026-12-29\ntags:\n  - mdx\n  - mdc\n---',
      '## 原生 Markdown 直通 UI 库 + 导出博客',
      '下方分割线与表格使用 **原生 Markdown** 编写，渲染时自动路由到 `@astrafoundry/design` 的原装 `Separator` 与 `Table` 套件。拖动滑块后点击右上角 **「导出博客」**，即可一键生成标准 `.mdx` 或 Nuxt `.mdc` 文件（支持固化当前值）。',
      '---',
      '| 特性 | 静态零依赖导出 | 博客端交互适配 |\n| :--- | :--- | :--- |\n| 原生 `---` / 表格 / 图片 | 直接兼容所有博客 | 自动路由到博客 UI 组件 |\n| `bind` / `action` 联动 | 固化当前值并剥离运行时属性 | 接入 `/blog` Provider 保留交互 |',
      '- [x] YAML Frontmatter 流式解析与导出\n- [x] GFM 表格、~~删除线~~ 与任务列表\n- [ ] 点右上角「导出博客」查看导出结果与接入代码',
      card('互动进度（导出静态版会自动写入当前值）', [
        tag('ProgressBar', { label: '完成度', bind: 'reading', value: 70, tone: 'result' }),
        tag('Slider', { label: '调整进度', bind: 'reading' })
      ])
    ].join('\n\n')
    case 'recovery': return [
      '## 修复进度显示',
      '把 ProgressBar 的 value 改成 **45**。观察诊断消失，拖动滑块检查联动。',
      tag('Slider', { label: '任务进度', bind: 'task', value: 45 }),
      tag('ProgressBar', { label: '已完成', bind: 'task', value: 120 }),
      tag('Meter', { label: '任务进度', bind: 'task' })
    ].join('\n\n')
    default: return [
      '## 杭州一日游',
      tag('Badge', { tone: 'success' }, '西湖 · 步行与游船'),
      card('09:00 · 白堤', ['从断桥向西步行，沿途经过平湖秋月，在孤山喝杯茶。', task('带上水和遮阳帽')]),
      card('14:00 · 游湖', ['从中山公园码头乘船，傍晚到湖滨看日落。', task('确认末班船时间')]),
      tag('Alert', { tone: 'info', title: '雨天备选' }, '如果游船停航，下午可以改逛西湖博物馆。')
    ].join('\n\n')
  }
}
