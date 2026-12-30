import readmeZh from '../../README.md?raw'
import compatibilityZh from '../../COMPATIBILITY.md?raw'
import actionsServicesZh from '../../docs/actions-services.md?raw'
import apiZh from '../../docs/api.md?raw'
import blogPortabilityZh from '../../docs/blog-portability.md?raw'
import chatZh from '../../docs/chat.md?raw'
import componentsZh from '../../docs/components.md?raw'
import actionsServicesEn from '../../docs/en/actions-services.md?raw'
import apiEn from '../../docs/en/api.md?raw'
import blogPortabilityEn from '../../docs/en/blog-portability.md?raw'
import chatEn from '../../docs/en/chat.md?raw'
import compatibilityEn from '../../docs/en/COMPATIBILITY.md?raw'
import componentsEn from '../../docs/en/components.md?raw'
import examplesReadmeEn from '../../docs/en/examples/README.md?raw'
import gettingStartedEn from '../../docs/en/getting-started.md?raw'
import kitsEn from '../../docs/en/kits.md?raw'
import presetsEn from '../../docs/en/presets.md?raw'
import readmeEn from '../../docs/en/README.md?raw'
import streamingEn from '../../docs/en/streaming.md?raw'
import examplesReadmeZh from '../../docs/examples/README.md?raw'
import hangzhouMdcSource from '../../docs/examples/hangzhou.mdc?raw'
import hangzhouMdxSource from '../../docs/examples/hangzhou.mdx?raw'
import hangzhouTreeSource from '../../docs/examples/hangzhou.tree.json?raw'
import layoutMdcSource from '../../docs/examples/layout.mdc?raw'
import layoutMdxSource from '../../docs/examples/layout.mdx?raw'
import meanValueMdxSource from '../../docs/examples/mean-value.mdx?raw'
import recoveryJsonSource from '../../docs/examples/recovery.json?raw'
import gettingStartedZh from '../../docs/getting-started.md?raw'
import kitsZh from '../../docs/kits.md?raw'
import presetsZh from '../../docs/presets.md?raw'
import streamingZh from '../../docs/streaming.md?raw'
import type { Locale } from '../shared/i18n.ts'
import { demoHref } from '../shared/playground.ts'
import type { DocGroupId, DocPage, ExampleFile } from './catalog.ts'

export const docGroupsByLocale: Record<Locale, ReadonlyArray<{ id: DocGroupId; label: string }>> = {
  zh: [
    { id: 'start', label: '入门与总览' },
    { id: 'guides', label: '核心指南' },
    { id: 'reference', label: '参考与样例' }
  ],
  en: [
    { id: 'start', label: 'Getting Started' },
    { id: 'guides', label: 'Core Guides' },
    { id: 'reference', label: 'Reference & Samples' }
  ]
}

export const docPagesByLocale: Record<Locale, readonly DocPage[]> = {
  zh: [
    {
      id: 'getting-started',
      group: 'start',
      title: '快速上手',
      shortTitle: '快速上手',
      path: 'docs/getting-started.md',
      description: '包架构、Vue 3 / React 18+ 接入、MDX / MDC 切换、流式会话与数学公式',
      source: gettingStartedZh,
      related: [
        { label: 'AstraFoundry (React)', href: demoHref('astra') },
        { label: 'Element Plus (Vue 3)', href: demoHref('element') },
        { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
      ]
    },
    {
      id: 'overview',
      group: 'start',
      title: '项目总览',
      shortTitle: '项目总览 (README)',
      path: 'README.md',
      description: '核心定位、文档导航、本地演示入口、最小接入代码与仓库目录',
      source: readmeZh,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: '官网实时舞台', href: './#live-demo' }
      ]
    },
    {
      id: 'chat',
      group: 'start',
      title: 'Playground 与对话联调',
      shortTitle: 'Playground 与对话',
      path: 'docs/chat.md',
      description: '本地模拟对话、本机代理与浏览器 BYOK 配置、三大 UI 库演示说明',
      source: chatZh,
      related: [
        { label: 'AstraFoundry 对话', href: demoHref('astra', { chat: true }) },
        { label: 'Element Plus 对话', href: demoHref('element', { chat: true }) },
        { label: 'Reka UI 对话', href: demoHref('reka', { chat: true }) }
      ]
    },
    {
      id: 'components',
      group: 'guides',
      title: '组件注册与 UI 库适配',
      shortTitle: '组件与 UI 库适配',
      path: 'docs/components.md',
      description: 'ComponentContract、Shape 校验、编译器提取、第三方库映射、内置布局与热换库',
      source: componentsZh,
      related: [
        { label: 'Reka UI 热换库示例', href: demoHref('reka') },
        { label: 'Element Plus 注册示例', href: demoHref('element') }
      ]
    },
    {
      id: 'streaming',
      group: 'guides',
      title: '流式渲染、预览与容错',
      shortTitle: '流式渲染与容错',
      path: 'docs/streaming.md',
      description: 'preview 策略、骨架占位、逐字动效、展示属性容错、错误边界与诊断码',
      source: streamingZh,
      related: [
        { label: 'Element Plus 流式回放', href: demoHref('element', { example: 'stream' }) },
        { label: 'AstraFoundry 局部容错', href: demoHref('astra', { example: 'recovery' }) }
      ]
    },
    {
      id: 'actions-services',
      group: 'guides',
      title: '状态、动作、服务与模型集成',
      shortTitle: '状态、动作与服务',
      path: 'docs/actions-services.md',
      description: 'bind 联动、id / action 路由、外部服务权限调度与 generatePrompt 对接大模型',
      source: actionsServicesZh,
      related: [
        { label: 'Reka UI 地图动作', href: demoHref('reka', { example: 'map' }) },
        { label: 'AstraFoundry 状态联动', href: demoHref('astra', { example: 'reading' }) }
      ]
    },
    {
      id: 'blog-portability',
      group: 'guides',
      title: '博客站无缝移植（MDX / MDC）',
      shortTitle: '博客站无缝移植',
      path: 'docs/blog-portability.md',
      description: '标准 MDX v2/v3 与 @nuxtjs/mdc 导出、状态固化、原生 Markdown 路由与博客适配层',
      source: blogPortabilityZh,
      related: [
        { label: 'AstraFoundry 博客移植', href: demoHref('astra', { example: 'blog' }) },
        { label: 'Element Plus 博客移植', href: demoHref('element', { example: 'blog' }) }
      ]
    },
    {
      id: 'kits',
      group: 'guides',
      title: '官方套件指南',
      shortTitle: '官方套件指南',
      path: 'docs/kits.md',
      description: '@intelligent-md/function-plot 函数图与 @intelligent-md/map 地图套件接入',
      source: kitsZh,
      related: [
        { label: 'AstraFoundry 函数图', href: demoHref('astra', { example: 'quadratic' }) },
        { label: 'Reka UI 地图示例', href: demoHref('reka', { example: 'map' }) }
      ]
    },
    {
      id: 'presets',
      group: 'guides',
      title: 'UI 预设指南（Presets）',
      shortTitle: 'UI 预设指南',
      path: 'docs/presets.md',
      description: 'definePreset / presets 组合机制与 AstraFoundry、Element Plus、Reka UI 官方预设',
      source: presetsZh,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: 'Element Plus Demo', href: demoHref('element') },
        { label: 'Reka UI Demo', href: demoHref('reka') }
      ]
    },
    {
      id: 'api',
      group: 'reference',
      title: 'API 参考',
      shortTitle: 'API 参考',
      path: 'docs/api.md',
      description: 'runtime、react、vue、parser、compiler 与 core 全部公开接口与类型签名',
      source: apiZh
    },
    {
      id: 'compatibility',
      group: 'reference',
      title: '语法兼容表',
      shortTitle: '语法兼容表',
      path: 'COMPATIBILITY.md',
      description: 'MDX / MDC 声明式子集输入约定、解析与流式额度及容错降级边界',
      source: compatibilityZh
    },
    {
      id: 'examples',
      group: 'reference',
      title: '样例与容错夹具',
      shortTitle: '样例与容错夹具',
      path: 'docs/examples/README.md',
      description: '双格式标准输入、期望语义树与故障恢复测试夹具说明',
      source: examplesReadmeZh,
      related: [
        { label: 'Element Plus 杭州一日游', href: demoHref('element', { example: 'tour' }) },
        { label: 'Reka UI 内置布局', href: demoHref('reka', { example: 'layout' }) }
      ]
    }
  ],
  en: [
    {
      id: 'getting-started',
      group: 'start',
      title: 'Getting Started',
      shortTitle: 'Getting Started',
      path: 'docs/en/getting-started.md',
      description: 'Package architecture, Vue 3 / React 18+ setup, MDX / MDC switching, streaming sessions, and math',
      source: gettingStartedEn,
      related: [
        { label: 'AstraFoundry (React)', href: demoHref('astra') },
        { label: 'Element Plus (Vue 3)', href: demoHref('element') },
        { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
      ]
    },
    {
      id: 'overview',
      group: 'start',
      title: 'Overview',
      shortTitle: 'Overview (README)',
      path: 'docs/en/README.md',
      description: 'Core architecture, doc map, local playgrounds, minimal integration, and repository layout',
      source: readmeEn,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: 'Landing Live Stage', href: './#live-demo' }
      ]
    },
    {
      id: 'chat',
      group: 'start',
      title: 'Playground & Chat',
      shortTitle: 'Playground & Chat',
      path: 'docs/en/chat.md',
      description: 'Local mock chat, local proxy & browser BYOK setup, and the 3 UI library playgrounds',
      source: chatEn,
      related: [
        { label: 'AstraFoundry Chat', href: demoHref('astra', { chat: true }) },
        { label: 'Element Plus Chat', href: demoHref('element', { chat: true }) },
        { label: 'Reka UI Chat', href: demoHref('reka', { chat: true }) }
      ]
    },
    {
      id: 'components',
      group: 'guides',
      title: 'Components & UI Libraries',
      shortTitle: 'Components & UI Libraries',
      path: 'docs/en/components.md',
      description: 'ComponentContract, Shape validation, compiler extraction, UI library mapping, layouts, and hot-swap',
      source: componentsEn,
      related: [
        { label: 'Reka UI Hot-Swap Demo', href: demoHref('reka') },
        { label: 'Element Plus Registration', href: demoHref('element') }
      ]
    },
    {
      id: 'streaming',
      group: 'guides',
      title: 'Streaming & Fault Tolerance',
      shortTitle: 'Streaming & Fault Tolerance',
      path: 'docs/en/streaming.md',
      description: 'preview policies, skeleton placeholders, streaming animations, display prop recovery, and diagnostics',
      source: streamingEn,
      related: [
        { label: 'Element Plus Stream Replay', href: demoHref('element', { example: 'stream' }) },
        { label: 'AstraFoundry Fault Isolation', href: demoHref('astra', { example: 'recovery' }) }
      ]
    },
    {
      id: 'actions-services',
      group: 'guides',
      title: 'State, Actions & Services',
      shortTitle: 'State, Actions & Services',
      path: 'docs/en/actions-services.md',
      description: 'bind sync, id / action routing, authorized external services, and generatePrompt LLM integration',
      source: actionsServicesEn,
      related: [
        { label: 'Reka UI Map Actions', href: demoHref('reka', { example: 'map' }) },
        { label: 'AstraFoundry Shared State', href: demoHref('astra', { example: 'reading' }) }
      ]
    },
    {
      id: 'blog-portability',
      group: 'guides',
      title: 'Blog Portability (MDX / MDC)',
      shortTitle: 'Blog Portability',
      path: 'docs/en/blog-portability.md',
      description: 'Standard MDX v2/v3 & @nuxtjs/mdc export, frozen state, native Markdown routing, and blog adapters',
      source: blogPortabilityEn,
      related: [
        { label: 'AstraFoundry Blog Export', href: demoHref('astra', { example: 'blog' }) },
        { label: 'Element Plus Blog Export', href: demoHref('element', { example: 'blog' }) }
      ]
    },
    {
      id: 'kits',
      group: 'guides',
      title: 'Official Kits',
      shortTitle: 'Official Kits',
      path: 'docs/en/kits.md',
      description: '@intelligent-md/function-plot and @intelligent-md/map kit integration guides',
      source: kitsEn,
      related: [
        { label: 'AstraFoundry Function Plot', href: demoHref('astra', { example: 'quadratic' }) },
        { label: 'Reka UI Map Demo', href: demoHref('reka', { example: 'map' }) }
      ]
    },
    {
      id: 'presets',
      group: 'guides',
      title: 'UI Presets',
      shortTitle: 'UI Presets',
      path: 'docs/en/presets.md',
      description: 'definePreset / presets composition and official AstraFoundry, Element Plus, and Reka UI presets',
      source: presetsEn,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: 'Element Plus Demo', href: demoHref('element') },
        { label: 'Reka UI Demo', href: demoHref('reka') }
      ]
    },
    {
      id: 'api',
      group: 'reference',
      title: 'API Reference',
      shortTitle: 'API Reference',
      path: 'docs/en/api.md',
      description: 'Public APIs and TypeScript signatures across runtime, react, vue, parser, compiler, and core',
      source: apiEn
    },
    {
      id: 'compatibility',
      group: 'reference',
      title: 'Compatibility Matrix',
      shortTitle: 'Compatibility Matrix',
      path: 'docs/en/COMPATIBILITY.md',
      description: 'Declarative MDX / MDC subset input rules, streaming limits, and degradation guarantees',
      source: compatibilityEn
    },
    {
      id: 'examples',
      group: 'reference',
      title: 'Samples & Recovery Fixtures',
      shortTitle: 'Samples & Fixtures',
      path: 'docs/en/examples/README.md',
      description: 'Dual-format reference samples, expected semantic trees, and fault recovery test fixtures',
      source: examplesReadmeEn,
      related: [
        { label: 'Element Plus Hangzhou Tour', href: demoHref('element', { example: 'tour' }) },
        { label: 'Reka UI Built-in Layouts', href: demoHref('reka', { example: 'layout' }) }
      ]
    }
  ]
}

export const exampleFiles: readonly ExampleFile[] = [
  { path: 'docs/examples/hangzhou.mdx', name: 'hangzhou.mdx', lang: 'mdx', content: hangzhouMdxSource },
  { path: 'docs/examples/hangzhou.mdc', name: 'hangzhou.mdc', lang: 'mdc', content: hangzhouMdcSource },
  { path: 'docs/examples/hangzhou.tree.json', name: 'hangzhou.tree.json', lang: 'json', content: hangzhouTreeSource },
  { path: 'docs/examples/layout.mdx', name: 'layout.mdx', lang: 'mdx', content: layoutMdxSource },
  { path: 'docs/examples/layout.mdc', name: 'layout.mdc', lang: 'mdc', content: layoutMdcSource },
  { path: 'docs/examples/mean-value.mdx', name: 'mean-value.mdx', lang: 'mdx', content: meanValueMdxSource },
  { path: 'docs/examples/recovery.json', name: 'recovery.json', lang: 'json', content: recoveryJsonSource }
]
