import { createTag } from '../tag.ts'
import type { HeroPresetId, SiteContent } from './content.ts'

export function heroSourceZh(preset: HeroPresetId, format: 'mdx' | 'mdc') {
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
        tag('ProgressBar', { label: '已完成', bind: 'reading', value: 65, tone: 'result' }),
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
      '下方的 `---` 与表格全部用原生 Markdown 书写，已直接路由到 `@astrafoundry/design` 原装 `Separator` 与 `Table` 套件。',
      '---',
      '| 写法 | 渲染组件 | 博客移植 |\n| :--- | :--- | :--- |\n| `---` | `Divider` (`Separator`) | 标准 Markdown 分割线 |\n| GFM 表格 | 原装 `Table` 套件 | 零改造兼容 MDX / MDC |',
      tag('Card', { title: '互动状态（导出静态版自动固化）' }, [
        tag('ProgressBar', { label: '进度', bind: 'reading', value: 70, tone: 'result' }),
        tag('Slider', { label: '拖动再导出', bind: 'reading' })
      ].join('\n'))
    ].join('\n\n')
  }
  return [
    '## 单个组件异常不影响阅读',
    '下方 `ProgressBar` 传入了越界值 **120**。把左侧的 `120` 改为 `45`，诊断会立即消失。',
    tag('Slider', { label: '任务进度', bind: 'task', value: 45 }),
    tag('ProgressBar', { label: '已完成', bind: 'task', value: 120 }),
    tag('Meter', { label: '任务进度', bind: 'task' })
  ].join('\n\n')
}

export const siteContentZh: SiteContent = {
  title: 'intelligent-md · 流式 Markdown 交互式组件引擎',
  header: {
    navAria: '主导航',
    docs: '文档',
    playground: 'Playground',
    localeLabel: '切换语言',
    toLight: '切换到浅色主题',
    toDark: '切换到深色主题'
  },
  hero: {
    title: '让流式 Markdown 长出可交互的界面',
    subtitle: '面向 Vue 3 与 React 的流式 MDX / MDC 渲染引擎，直接接入你现有的 UI 组件库，用于 AI 对话界面与可移植的交互文档。',
    primaryCta: 'Playground',
    docsCta: '阅读文档'
  },
  stage: {
    sectionAria: '交互式实时预览',
    presetLabel: '演示场景',
    formatLabel: '文档格式',
    exportButton: '导出博客',
    stopPlayback: '停止回放',
    startPlayback: '流式回放',
    sourceSuffix: '源码',
    editableBadge: '可编辑',
    reset: '重置',
    editorAria: '首页演示源码',
    previewTitle: '实时渲染',
    streamingBadge: '流式输入中…',
    drawerClose: '关闭',
    drawerTitle: '导出博客 MDX / MDC'
  },
  heroPresets: [
    { id: 'plot', label: '函数图像' },
    { id: 'bind', label: '状态联动' },
    { id: 'blog', label: '博客移植' },
    { id: 'recovery', label: '局部容错' }
  ],
  libraries: {
    heading: '一套引擎，无缝接入主流 UI 库',
    subtitle: '不再维护自定义演示组件。下方每个 Playground 均直接接入真实的第三方 UI 库，并附带可编辑源码、流式回放、契约检查与多轮对话。',
    openDemo: name => `进入 ${name} Demo`,
    chatLabel: '对话',
    chatAria: name => `${name} 模型对话`,
    items: [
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
        description: '基于无头组件库 Reka UI，演示数组型滑块编解码映射、内置响应式网格布局、OpenStreetMap 地图定位与缩放与运行时热切换 Element Plus。',
        highlights: ['8 个涵盖地图动作、函数图与内置布局的示例', '一键热切换 Reka UI / Element Plus 滑块不丢状态', '完整演示 geocode 服务与 action 实例路由'],
        examplesCount: '8 个示例',
        emphasis: 'plain'
      }
    ]
  },
  capabilities: {
    heading: '专为流式生成场景设计的组件协议',
    subtitle: '解析器、运行时和框架渲染器分层解耦。核心包零 DOM、零框架依赖，面向大模型流式输出的各类边界情况做了完整容错。',
    items: [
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
    ]
  },
  quickstart: {
    heading: '把现有组件注册成声明式标签',
    subtitle: '无需改造业务组件源码，通过注册表完成字段映射与类型契约即可同时获得解析校验、流式渲染与大模型 Prompt Schema。',
    docsCardTitle: '查看完整文档',
    docsCardBody: '了解包架构与按需组合、组件契约、流式容错、博客站移植、官方套件、API 参考以及本机代理 / BYOK 对话联调指南。',
    browseDocs: '浏览文档',
    apiRef: 'API 参考',
    codeLabels: { writing: '编写中', ready: '就绪', copy: '复制代码', copied: '已复制' },
    tabs: [
      {
        id: 'react-astra',
        label: 'AstraFoundry',
        lang: 'tsx',
        code: `import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra(),
    presetAstraFunctionPlot()
  ]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="进度" value={65} />\\n')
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
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [presetElementPlus()]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="进度" value={65} />\\n')
session.append('<Slider bind="p" label="进度" />')
session.finish()

createApp({
  render: () => h(IntelligentMarkdown, { session })
}).mount('#app')`
      },
      {
        id: 'vue-reka',
        label: 'Reka UI',
        lang: 'ts',
        code: `import { createApp, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetReka } from '@intelligent-md/preset-reka'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-reka/style.css' // 可省略以保持完全无头

const runtime = createIntelligentMD({
  presets: [presetReka()]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="进度" value={65} />\\n')
session.append('<Slider bind="p" label="进度" />')
session.finish()

createApp({
  render: () => h(IntelligentMarkdown, { session })
}).mount('#app')`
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

// 2. 博客端复用同一套 Preset（自动路由原生 hr / img / table 及子元素）
// React (Next.js / Astro / Docusaurus): @intelligent-md/react/blog
import { createMDXBlog } from '@intelligent-md/react/blog'
import { presetAstra } from '@intelligent-md/preset-astra'
const blog = createMDXBlog({ presets: [presetAstra()] })
// <blog.Provider><Post components={blog.components} /></blog.Provider>

// Vue (Nuxt Content / @nuxtjs/mdc): @intelligent-md/vue/blog
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
const mdcBlog = createMDCBlog({ presets: [presetElementPlus()] })
// app.use(mdcBlog.plugin)`
      }
    ]
  },
  footer: {
    tagline: '面向 Vue 3 与 React 18/19 的流式 Markdown 交互式组件引擎。',
    demosTitle: 'UI 库 Demo',
    chatTitle: '对话联调',
    chatNames: { astra: 'AstraFoundry 对话', element: 'Element Plus 对话', reka: 'Reka UI 对话' },
    docsTitle: '使用文档',
    docsLinks: [
      { id: 'getting-started', label: '快速上手' },
      { id: 'presets', label: 'UI 预设指南' },
      { id: 'components', label: '组件与 UI 库适配' },
      { id: 'markdown', label: '布局、方言与路由' },
      { id: 'streaming', label: '流式渲染与容错' },
      { id: 'blog-portability', label: '博客站无缝移植' },
      { id: 'function-plot', label: '函数图套件' },
      { id: 'map', label: '地图套件' },
      { id: 'api', label: 'API 参考' }
    ],
    openSourceTitle: '开源与双格式'
  }
}
