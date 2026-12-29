import { createTag } from '../tag.ts'
import type { LibraryId } from '../shared/playground.ts'

export type HeroPresetId = 'plot' | 'bind' | 'blog' | 'recovery'

export const heroPresets: ReadonlyArray<{ id: HeroPresetId; label: string }> = [
  { id: 'plot', label: '函数图像' },
  { id: 'bind', label: '状态联动' },
  { id: 'blog', label: '博客移植' },
  { id: 'recovery', label: '局部容错' }
]

export function heroSource(preset: HeroPresetId, format: 'mdx' | 'mdc') {
  const tag = createTag(format)
  if (preset === 'plot') {
    return [
      '## 探索二次函数 $y=ax^2$',
      '直接拖动系数 $a$ 或在坐标系上滑动取点，修改左侧表达式也会即时重绘。',
      tag('FunctionPlot', {
        title: '开口方向与宽度',
        xMin: -4,
        xMax: 4,
        yMin: -12,
        yMax: 12,
        cursor: 2,
        parameters: [{ name: 'a', min: -3, max: 3, value: 1, step: 0.25 }],
        curves: [{ expression: 'a*x^2', label: '$y=ax^2$' }]
      }),
      '当 $a>0$ 时开口向上，$|a|$ 越大抛物线越窄。'
    ].join('\n\n')
  }
  if (preset === 'bind') {
    return [
      '## 本周阅读计划',
      '每天读 **30 分钟**，拖动滑块或点击按钮，进度条与文档状态实时同步。',
      tag('Card', { title: '阅读进度' }, [
        tag('Progress', { label: '已完成', bind: 'reading', value: 65, tone: 'result' }),
        tag('Slider', { label: '阅读进度', bind: 'reading' }),
        tag('Button', { bind: 'reading', target: 100 }, '标为读完')
      ].join('\n')),
      tag('Checkbox', { checked: true }, '读完第十五章'),
      tag('Checkbox', {}, '摘录一段喜欢的对话')
    ].join('\n\n')
  }
  if (preset === 'blog') {
    return [
      '---\ntitle: 可交互博客文章\ndate: 2026-12-29\ntags:\n  - mdx\n  - mdc\n---',
      '## 原生 Markdown 路由与博客导出',
      '下方的 `---` 与表格全部用原生 Markdown 书写，已直接路由到 `Separator` 与自定义 `Table`。',
      '---',
      '| 写法 | 渲染组件 | 博客移植 |\n| :--- | :--- | :--- |\n| `---` | `Separator` | 标准 Markdown 分割线 |\n| GFM 表格 | 自定义 `Table` | 零改造兼容 MDX / MDC |',
      tag('Card', { title: '互动状态（导出静态版自动固化）' }, [
        tag('Progress', { label: '进度', bind: 'reading', value: 70, tone: 'result' }),
        tag('Slider', { label: '拖动再导出', bind: 'reading' })
      ].join('\n'))
    ].join('\n\n')
  }
  return [
    '## 单个组件异常不影响阅读',
    '下方 `Progress` 传入了越界值 **120**。把左侧的 `120` 改为 `45`，诊断会立即消失。',
    tag('Slider', { label: '任务进度', bind: 'task', value: 45 }),
    tag('Progress', { label: '已完成', bind: 'task', value: 120 }),
    tag('Meter', { label: '任务进度', bind: 'task' })
  ].join('\n\n')
}

export type LibraryShowcase = {
  id: LibraryId
  name: string
  subtitle: string
  framework: string
  stack: readonly string[]
  description: string
  highlights: readonly string[]
  examplesCount: string
  emphasis?: 'plain' | 'focus'
}

export const libraryShowcases: readonly LibraryShowcase[] = [
  {
    id: 'astra',
    name: 'AstraFoundry',
    subtitle: 'React 19 + Sunbeam 设计系统',
    framework: 'React 19',
    stack: ['@astrafoundry/design', 'FunctionPlot', '明暗主题'],
    description: '基于 React 19 与 Sunbeam 无障碍原语，集成官方 React 函数图套件，演示逐字模糊淡入、公式缓存与浅色/深色主题无缝切换。',
    highlights: ['10 个可编辑示例与实时 MDX / MDC 预览', '内置参数化函数图、博客导出与键盘取点交互', '支持本机代理与浏览器自定义凭据对话'],
    examplesCount: '10 个示例',
    emphasis: 'focus'
  },
  {
    id: 'element',
    name: 'Element Plus',
    subtitle: 'Vue 3 企业级组件库 + Vue ECharts',
    framework: 'Vue 3',
    stack: ['Element Plus', 'Vue ECharts', '精准骨架'],
    description: '直接将 Element Plus 表单、时间线、相册预览与按需 ECharts 图表注册为声明式标签，关闭内置布局由 ElRow / ElCol 接管排版。',
    highlights: ['18 个覆盖表单、图表、相册、博客与地图的示例', '零跳动骨架占位与部分属性流式渲染', '支持本机代理与浏览器自定义凭据对话'],
    examplesCount: '18 个示例',
    emphasis: 'plain'
  },
  {
    id: 'reka',
    name: 'Reka UI',
    subtitle: 'Vue 3 无头原语 + Leaflet + 热换库',
    framework: 'Vue 3',
    stack: ['Reka UI', 'Leaflet', '内置布局', '热换库'],
    description: '基于无头组件库 Reka UI，演示数组型滑块编解码映射、内置响应式网格布局、离线 Leaflet 地图服务调度与运行时热切换 Element Plus。',
    highlights: ['8 个涵盖地图动作、函数图与内置布局的示例', '一键热切换 Reka UI / Element Plus 滑块不丢状态', '完整演示 geocode 服务与 action 实例路由'],
    examplesCount: '8 个示例',
    emphasis: 'plain'
  }
]

export const capabilities = [
  {
    icon: 'blocks',
    title: '只接你的现成 UI 库',
    body: '不绑定任何内置样式或组件库。通过 props、events、encode、decode 声明式映射，直接接入 Element Plus、Reka UI、AstraFoundry 等任意 Vue / React 库。'
  },
  {
    icon: 'zap',
    title: '流式增量与骨架占位',
    body: '开标签未闭合前即可流式渲染已到达属性（preview: partial），并在必要字段就绪或父容器闭合前原地展示等高骨架，消除页面跳动。'
  },
  {
    icon: 'git-compare',
    title: '双向状态与动作路由',
    body: '用 bind="key" 在任意兼容控件间共享状态；用 id 与 action 安全派发地图定位、视图缩放等实例动作，全程受 Shape 契约约束。'
  },
  {
    icon: 'shield-check',
    title: '局部容错与原地重试',
    body: '标签损坏、属性越界或组件渲染抛错均被隔离在单个节点内降级提示，支持原地重试，周边正文与其他已挂载控件不受影响。'
  },
  {
    icon: 'braces',
    title: 'MDX / MDC 双格式与数学公式',
    body: '同一套组件契约自动支持 MDX 与 MDC 语法，通过 generatePrompt() 导出模型 JSON Schema，内置按需 KaTeX 渲染与超宽局部滚动。'
  },
  {
    icon: 'cpu',
    title: '服务鉴权与运行时热换库',
    body: '服务调用自带超时、竞态取消与文档级授权检查；调用 replaceComponents() 可在保留状态与键盘焦点的前提下热替换底层 UI 库。'
  }
] as const

export const quickstartTabs = [
  {
    id: 'react-astra',
    label: 'AstraFoundry',
    lang: 'tsx',
    code: `import { createRoot } from 'react-dom/client'
import { Button, Progress, Slider } from '@astrafoundry/design/ui'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import '@intelligent-md/react/math.css'

const runtime = createIntelligentMD({
  layouts: false,
  components: {
    Slider: {
      component: Slider,
      props: { label: 'aria-label' },
      events: { change: 'onValueChange' },
      decode: {
        change: (v: number | readonly number[]) => Array.isArray(v) ? v[0] : v
      }
    },
    Progress: {
      component: Progress,
      contract: {
        content: 'none',
        props: { value: { type: 'number', min: 0, max: 100, default: 0 } },
        model: { prop: 'value', event: 'change' },
        events: { change: { type: 'number', min: 0, max: 100 } }
      }
    },
    Button: { component: Button, events: { press: 'onClick' } }
  }
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<Progress bind="p" value={65} />\\n')
session.append('<Slider bind="p" label="进度" />')
session.finish()
createRoot(document.getElementById('app')!).render(
  <IntelligentMarkdown session={session} />
)`
  },
  {
    id: 'vue-element',
    label: 'Element Plus',
    lang: 'ts',
    code: `import { createApp, h } from 'vue'
import { ElSlider, ElProgress } from 'element-plus'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'

const runtime = createIntelligentMD({
  components: {
    ElSlider: {
      component: ElSlider,
      props: { value: 'modelValue', label: 'ariaLabel' },
      events: { change: 'update:modelValue' }
    },
    ElProgress: {
      component: ElProgress,
      contract: {
        content: 'none',
        props: { percentage: { type: 'number', min: 0, max: 100, default: 0 } },
        model: { prop: 'percentage', event: 'change' },
        events: { change: { type: 'number', min: 0, max: 100 } }
      }
    }
  }
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ElProgress bind="p" percentage={65} />\\n')
session.append('<ElSlider bind="p" label="进度" />')
session.finish()
createApp({
  render: () => h(IntelligentMarkdown, { session })
}).mount('#app')`
  },
  {
    id: 'vue-reka',
    label: 'Reka UI',
    lang: 'ts',
    code: `import { defineComponent, h } from 'vue'
import {
  SliderRoot, SliderTrack, SliderRange, SliderThumb
} from 'reka-ui'
import { createIntelligentMD } from '@intelligent-md/runtime'

const RekaSlider = defineComponent({
  props: {
    modelValue: { type: Array, required: true },
    label: String, min: Number, max: Number
  },
  emits: ['update:modelValue'],
  setup: (p, { emit }) => () => h(SliderRoot, {
    modelValue: p.modelValue as number[],
    min: p.min,
    max: p.max,
    'onUpdate:modelValue': (v?: number[]) => emit('update:modelValue', v)
  }, () => [
    h(SliderTrack, null, () => h(SliderRange)),
    h(SliderThumb, { 'aria-label': p.label })
  ])
})

const runtime = createIntelligentMD({
  components: {
    Slider: {
      component: RekaSlider,
      props: { value: 'modelValue' },
      events: { change: 'update:modelValue' },
      encode: { value: (n: number) => [n] },
      decode: { change: (xs: number[]) => xs[0] }
    }
  }
})`
  },
  {
    id: 'prompt',
    label: 'Prompt 契约',
    lang: 'ts',
    code: `// 1. 直接从运行时注册表导出严格 JSON 契约给大模型
const schema = runtime.generatePrompt({
  format: 'mdx',
  documentId: 'chat-1'
})

// 2. 开启流式会话，模型回答边吐 token 边增量解析渲染
const session = runtime.open({
  format: 'mdx',
  documentId: 'chat-1',
  recoverDisplayProps: true
})

for await (const delta of streamFromModel(schema, userQuestion)) {
  session.append(delta)
  session.flush()
}
session.finish()`
  },
  {
    id: 'blog-export',
    label: '博客站移植',
    lang: 'ts',
    code: `// 1. 从实时会话一键导出标准 MDX / Nuxt MDC（静态版自动固化当前 state）
const mdx = session.export({
  format: 'mdx',
  mode: 'static',
  frontmatter: { title: '杭州一日游', date: '2026-12-29' }
})
const mdc = session.export({ format: 'mdc', mode: 'static' })

// 2. 若博客端需保留 bind/action 交互与原生 Markdown 路由：
// React (Next.js / Astro / Docusaurus): @intelligent-md/react/blog
import { createMDXBlog } from '@intelligent-md/react/blog'
const blog = createMDXBlog({
  components: { Card, Slider, Button },
  markdown: { hr: 'Divider', img: 'Image', table: CustomTable }
})
// <blog.Provider><Post components={blog.components} /></blog.Provider>

// Vue (Nuxt Content / @nuxtjs/mdc): @intelligent-md/vue/blog
import { createMDCBlog } from '@intelligent-md/vue/blog'
const mdcBlog = createMDCBlog({ components: { Card, Slider, Button } })
// app.use(mdcBlog.plugin)`
  }
] as const
