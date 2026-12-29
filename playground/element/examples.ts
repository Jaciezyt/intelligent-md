import { createTag } from '../tag.ts'
import { renderExample, topics as chatTopics, type Format } from '../shared/topics.ts'
import { elementMarkup } from './markup.ts'

export const basics = [
  ['阅读计划', '做一份阅读计划，用滑块调节环形进度，再列出今天的阅读任务。', 'reading'],
  ['项目周报', '用示例数据生成项目周报，展示关键指标和各项任务的进度。', 'report'],
  ['杭州行程', '用时间线安排杭州半日游，留出休息时间。', 'itinerary'],
  ['体验反馈', '做一份简短的体验反馈问卷，包含评分、建议和回访意愿。', 'feedback']
] as const

export const topics = [...basics, ...chatTopics] as const
const documents = [
  ['杭州一日游', '杭州行程与西湖定位', 'tour'],
  ['流式行程', '流式回放杭州行程', 'stream'],
  ['内置布局', '用组件库布局展示西湖漫游路线', 'layout'],
  ['局部容错', '属性错误和后续控件的恢复', 'recovery'],
  ['博客移植', '原生 Markdown 表格/图片/分割线直通 Element Plus 并一键导出 MDX/MDC', 'blog']
] as const
export const groups = [
  ['基础示例', basics], ['对话示例', chatTopics], ['文档示例', documents]
] as const
export const samples = [...topics, ...documents] as const

export function example(index: number, format: Format) {
  if (index < basics.length) return basicExample(index, format)
  const ui = elementMarkup(format)
  if (index < topics.length) return renderExample(index - basics.length, ui)
  const tag = createTag(format)
  const slider = (ariaLabel: string) => tag('ElSlider', { bind: 'zoom', ariaLabel, modelValue: 8, min: 0, max: 18 })
  switch (samples[index][2]) {
    case 'layout': return [
      '## 西湖漫游', tag('ElTag', { type: 'primary' }, '半日行程'), tag('ElDivider', {}),
      ui.grid([
        ui.card('上午 · 断桥', '沿白堤向西，步行至孤山。\n\n**约 2.4 km**'),
        ui.card('午后 · 曲院风荷', '从岳湖出发，沿湖看荷花。\n\n**约 1.6 km**')
      ]),
      '**地图缩放**', slider('地图缩放')
    ].join('\n\n')
    case 'recovery': return [
      '## 上午行程', '上午散步。', slider('上午缩放'),
      '这里故意传入错误的属性。把标题改成字符串，观察诊断消失和两个滑块的联动。',
      tag('ElAlert', { title: 12 }), tag('ElAlert', { title: '湖边休息', type: 'success' }),
      '### 下午行程', '游湖。', slider('下午缩放')
    ].join('\n\n')
    case 'blog': return [
      '---\ntitle: 747 机型对比笔记\ndate: 2026-12-29\ntags:\n  - aviation\n  - mdx\n---',
      '## 原生 Markdown 直通 Element Plus + 一键导出博客',
      '下方的图片、分割线与表格全部使用 **原生 Markdown**，但渲染时已自动路由到 `ElImage`、`ElDivider` 与 `ElTable`。拖动滑块后点击右上角 **「导出博客」**，即可一键生成标准 MDX 或 Nuxt MDC（自动固化当前进度）。',
      '![747-400 翼梢小翼](wing400)',
      '---',
      '| 机型 | 航程 | 翼尖与发动机特征 |\n| :--- | ---: | :--- |\n| 747-400 | 13,450 km | 经典斜立翼梢小翼 |\n| 747-8 | 14,320 km | 后掠翼尖 + 锯齿形发动机后缘 |',
      '- [x] 支持 `![alt](url)` 与安全 `<img>` 自动路由\n- [x] 支持 GFM 表格直通 `ElTable`、~~旧版纯文本~~ 已升级\n- [ ] 点右上角「导出博客」复制或下载 `.mdx` / `.mdc`',
      tag('ElCard', { header: '阅读进度（导出静态版会自动固化当前值）' }, [
        tag('ElProgress', { percentage: 65, bind: 'reading', strokeWidth: 10 }),
        tag('ElSlider', { bind: 'reading', ariaLabel: '阅读进度', showInput: true })
      ].join('\n'))
    ].join('\n\n')
    case 'stream': return [
      '## 杭州一日游', '上午从断桥出发，沿白堤步行至孤山。', ui.map(),
      '### 下午行程', '乘船游湖，在曲院风荷下船。'
    ].join('\n\n')
    default: return ['## 杭州一日游', ui.map()].join('\n\n')
  }
}

function basicExample(index: number, format: Format) {
  const tag = createTag(format)
  switch (index) {
    case 0: return [
      '## 本周阅读计划',
      '每天留出 **30 分钟**，读完《小王子》。拖动滑块，更新阅读进度。',
      tag('ElCard', { header: '阅读进度' }, [
        tag('ElProgress', { type: 'circle', percentage: 65, bind: 'reading', strokeWidth: 10 }),
        tag('ElSlider', { bind: 'reading', ariaLabel: '阅读进度', showInput: true })
      ].join('\n')),
      '### 今日任务',
      tag('ElCheckbox', { modelValue: true }, '读完第十五章'),
      tag('ElCheckbox', {}, '摘录一段喜欢的对话'),
      tag('ElCheckbox', {}, '写下今天的阅读感想')
    ].join('\n\n')
    case 1: return [
      '## 产品研发周报',
      tag('ElTag', { type: 'success' }, '进展顺利 · 示例数据'),
      tag('ElCard', { header: '本周交付' }, [
        tag('ElStatistic', { title: '已完成任务', value: 18, suffix: ' / 24 项' }),
        tag('ElProgress', { percentage: 75, strokeWidth: 10 })
      ].join('\n')),
      '### 上线准备',
      '设计验收',
      tag('ElProgress', { percentage: 100, status: 'success' }),
      '回归测试',
      tag('ElProgress', { percentage: 60, status: 'warning' }),
      tag('ElAlert', { type: 'warning', title: '周五发布前需补齐移动端测试。' })
    ].join('\n\n')
    case 2: return [
      '## 杭州半日漫步',
      '沿着西湖北岸慢慢走，从断桥出发，到孤山喝杯茶。',
      tag('ElTimeline', {}, [
        tag('ElTimelineItem', { timestamp: '09:00', type: 'primary' }, '**断桥** · 从湖边出发，沿白堤向西走。'),
        tag('ElTimelineItem', { timestamp: '09:45', type: 'primary' }, '**平湖秋月** · 坐在湖边看一会儿远山。'),
        tag('ElTimelineItem', { timestamp: '10:30', type: 'success' }, '**孤山** · 在树荫下喝茶，休息半小时。'),
        tag('ElTimelineItem', { timestamp: '11:30', type: 'info', hollow: true }, '**西泠桥** · 结束散步，就近吃午餐。')
      ].join('\n')),
      tag('ElAlert', { title: '如果下雨，可以缩短白堤的步行时间。', type: 'info' })
    ].join('\n\n')
    default: return [
      '## 这次体验怎么样？',
      '试着点亮星星，再写下你的建议。',
      tag('ElCard', { header: '体验反馈' }, [
        '**整体评分**',
        tag('ElRate', { ariaLabel: '整体评分', modelValue: 4, showScore: true }),
        '**最希望改进的地方**',
        tag('ElInput', { type: 'textarea', ariaLabel: '建议', placeholder: '写下一个具体的使用场景…' }),
        tag('ElSwitch', { ariaLabel: '回访意愿', activeText: '愿意参加后续访谈' })
      ].join('\n\n')),
      tag('ElAlert', { type: 'info', title: '填写内容只保留在当前预览中。' })
    ].join('\n\n')
  }
}
