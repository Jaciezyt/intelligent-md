import { createTag } from '../tag.ts'

export const topics = [
  ['阅读计划', '做一份阅读计划，用 Reka 滑块调节进度并列出今日任务。', 'reading'],
  ['杭州地图', '用 OpenStreetMap 标记西湖沿途的三个景点，画出游览路线，并用滑块控制缩放。', 'map'],
  ['二次函数', '用可调参数的函数图讲解二次函数 y=ax²。', 'quadratic'],
  ['函数对比', '在同一坐标系里比较正弦函数与余弦函数。', 'functions'],
  ['内置布局', '用内置响应式网格和手风琴展示两条西湖漫游路线。', 'layout'],
  ['交互原语', '演示 Reka UI 开关、复选框、切换按钮与折叠面板。', 'controls']
] as const

const documents = [
  ['流式行程', '流式回放杭州行程并延迟挂载地图', 'stream'],
  ['局部容错', '修改越界进度值，验证诊断清除与滑块联动', 'recovery']
] as const

export const samples = [...topics, ...documents] as const

export function example(index: number, format: 'mdx' | 'mdc') {
  const tag = createTag(format)
  const slug = samples[index][2]
  switch (slug) {
    case 'reading': return [
      '## 本周阅读计划',
      '每天留出 **30 分钟**，读完《小王子》。拖动 Reka 滑块实时更新进度，也可以点击右上角「热换滑块库」切换成 Element Plus 滑块。',
      tag('Card', { title: '阅读进度' }, [
        tag('ProgressBar', { label: '已完成', bind: 'reading', value: 65 }),
        tag('Slider', { label: '阅读进度', bind: 'reading', min: 0, max: 100 })
      ].join('\n')),
      '### 今日任务',
      tag('Checkbox', { checked: true }, '读完第十五章'),
      tag('Checkbox', {}, '摘录一段喜欢的对话'),
      tag('Checkbox', {}, '写下今天的阅读感想')
    ].join('\n\n')
    case 'map': return [
      '## 杭州 · 西湖漫游',
      '从断桥经白堤到孤山。蓝线按示意坐标连接景点，实际步行请以现场指引为准。',
      tag('Slider', { label: '地图缩放', bind: 'zoom', min: 0, max: 18 }),
      tag('Map', {
        id: 'tour',
        place: '杭州',
        bind: 'zoom',
        markers: [
          { lat: 30.261, lng: 120.154, label: '断桥', color: 'green' },
          { lat: 30.255, lng: 120.143, label: '平湖秋月' },
          { lat: 30.254, lng: 120.133, label: '孤山', color: 'purple' }
        ],
        routes: [{
          color: 'blue',
          points: [
            { lat: 30.261, lng: 120.154 },
            { lat: 30.259, lng: 120.15 },
            { lat: 30.255, lng: 120.143 },
            { lat: 30.253, lng: 120.14 },
            { lat: 30.254, lng: 120.133 }
          ]
        }]
      }),
      tag('Row', { gap: 'sm' }, [
        tag('Button', { action: 'tour.flyTo', args: { place: '西湖' } }, '定位西湖'),
        tag('Button', { action: 'tour.fitBounds', args: {
          southWest: { lat: 30.23, lng: 120.12 },
          northEast: { lat: 30.28, lng: 120.16 }
        } }, '查看全程')
      ].join('\n'))
    ].join('\n\n')
    case 'quadratic': return [
      '## 二次函数 $y=ax^2$',
      '滑块来自 `useComponents()` 复用当前注册的 Reka 滑块，参数变化即时重绘曲线。',
      tag('FunctionPlot', {
        title: '改变开口方向和宽度',
        xMin: -4,
        xMax: 4,
        yMin: -13,
        yMax: 13,
        cursor: 2,
        parameters: [{ name: 'a', min: -3, max: 3, value: 1, step: 0.25 }],
        curves: [{ expression: 'a*x^2', label: '$y=ax^2$' }]
      }),
      '当 $a>0$ 时开口向上，$a<0$ 时开口向下。$|a|$ 越大，开口越窄。'
    ].join('\n\n')
    case 'functions': return [
      '## 正弦与余弦',
      '两条曲线的周期均为 $2\\pi$。沿横轴移动指针或使用方向键查看同一 $x$ 处的两个函数值。',
      tag('FunctionPlot', {
        title: '同一坐标系中的两条曲线',
        xMin: -6.5,
        xMax: 6.5,
        yMin: -1.35,
        yMax: 1.35,
        curves: [{ expression: 'sin(x)', label: '$y=\\sin x$' }, { expression: 'cos(x)', label: '$y=\\cos x$' }]
      }),
      '把正弦曲线向左平移 $\\frac{\\pi}{2}$ 即可得到余弦曲线。'
    ].join('\n\n')
    case 'layout': return [
      '## 西湖漫游 · 内置布局',
      '无需 UI 库网格组件，运行时内置 `Stack`、`Grid`、`Row`、`Box`、`Spacer`、`Divider` 自动响应式折列。',
      tag('Stack', { gap: 'md' }, [
        tag('Row', { gap: 'sm', justify: 'between' }, ['**半日路线**', tag('Spacer', { size: 'sm' }), '步行为主'].join('\n')),
        tag('Divider', {}),
        tag('Grid', { columns: 2, gap: 'md' }, [
          tag('Box', { padding: 'sm' }, tag('Card', { title: '上午 · 断桥' }, '沿白堤向西步行至孤山，全程 **约 2.4 km**。')),
          tag('Box', { padding: 'sm' }, tag('Card', { title: '午后 · 曲院风荷' }, '从岳湖出发沿湖观荷，全程 **约 1.6 km**。'))
        ].join('\n')),
        tag('Slider', { label: '路线地图缩放', bind: 'zoom', min: 0, max: 18 })
      ].join('\n'))
    ].join('\n\n')
    case 'controls': return [
      '## Reka UI 无头原语组合',
      '全部交互语义与无障碍键盘导航均由 Reka UI 提供，文档层只声明纯数据契约。',
      tag('Accordion', { defaultOpen: 'notify' }, [
        tag('AccordionItem', { value: 'notify', title: '通知与提醒偏好' }, [
          tag('Switch', { checked: true }, '开启流式完成提醒'),
          tag('Checkbox', { checked: true }, '在源码改动时自动刷新预览')
        ].join('\n')),
        tag('AccordionItem', { value: 'pin', title: '快捷切换与分割线' }, [
          '点击下方切换按钮，观察受控状态更新。',
          tag('Toggle', {}, '收藏当前配置'),
          tag('Divider', {}),
          '所有控件状态在流式更新期间自动保持。'
        ].join('\n'))
      ].join('\n'))
    ].join('\n\n')
    case 'stream': return [
      '## 杭州一日游',
      '上午从断桥出发，沿白堤步行至孤山。',
      tag('Slider', { label: '缩放', bind: 'zoom', min: 0, max: 18 }),
      tag('Map', {
        id: 'tour',
        place: '杭州',
        bind: 'zoom',
        markers: [{ lat: 30.25, lng: 120.14, label: '西湖' }]
      }),
      '### 下午行程',
      '乘船游湖，在曲院风荷下船。',
      tag('Button', { action: 'tour.flyTo', args: { place: '西湖' } }, '查看西湖')
    ].join('\n\n')
    default: return [
      '## 局部容错与状态保持',
      '下方 `ProgressBar` 故意传入越界值 **120**。在左侧把 `120` 改为 `45`，诊断立即消失，且上下两个滑块始终同步联动。',
      tag('Slider', { label: '上午进度', bind: 'task', value: 45, min: 0, max: 100 }),
      tag('ProgressBar', { label: '任务完成度', bind: 'task', value: 120 }),
      tag('Slider', { label: '下午进度', bind: 'task', min: 0, max: 100 })
    ].join('\n\n')
  }
}
