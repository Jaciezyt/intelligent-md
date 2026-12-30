import readmeEn from '../../README.md?raw'
import readmeZh from '../../README.zh-CN.md?raw'
import compatibilityZh from '../../COMPATIBILITY.md?raw'
import actionsServicesZh from '../../docs/actions-services.md?raw'
import apiZh from '../../docs/api.md?raw'
import blogPortabilityZh from '../../docs/blog-portability.md?raw'
import chatZh from '../../docs/chat.md?raw'
import compilerZh from '../../docs/compiler.md?raw'
import componentsZh from '../../docs/components.md?raw'
import actionsServicesEn from '../../docs/en/actions-services.md?raw'
import apiEn from '../../docs/en/api.md?raw'
import blogPortabilityEn from '../../docs/en/blog-portability.md?raw'
import chatEn from '../../docs/en/chat.md?raw'
import compatibilityEn from '../../docs/en/COMPATIBILITY.md?raw'
import compilerEn from '../../docs/en/compiler.md?raw'
import componentsEn from '../../docs/en/components.md?raw'
import examplesReadmeEn from '../../docs/en/examples/README.md?raw'
import functionPlotEn from '../../docs/en/function-plot.md?raw'
import gettingStartedEn from '../../docs/en/getting-started.md?raw'
import mapEn from '../../docs/en/map.md?raw'
import markdownEn from '../../docs/en/markdown.md?raw'
import presetsEn from '../../docs/en/presets.md?raw'
import streamingEn from '../../docs/en/streaming.md?raw'
import examplesReadmeZh from '../../docs/examples/README.md?raw'
import hangzhouMdcSource from '../../docs/examples/hangzhou.mdc?raw'
import hangzhouMdxSource from '../../docs/examples/hangzhou.mdx?raw'
import hangzhouTreeSource from '../../docs/examples/hangzhou.tree.json?raw'
import layoutMdcSource from '../../docs/examples/layout.mdc?raw'
import layoutMdxSource from '../../docs/examples/layout.mdx?raw'
import meanValueMdxSource from '../../docs/examples/mean-value.mdx?raw'
import recoveryJsonSource from '../../docs/examples/recovery.json?raw'
import functionPlotZh from '../../docs/function-plot.md?raw'
import gettingStartedZh from '../../docs/getting-started.md?raw'
import mapZh from '../../docs/map.md?raw'
import markdownZh from '../../docs/markdown.md?raw'
import presetsZh from '../../docs/presets.md?raw'
import streamingZh from '../../docs/streaming.md?raw'
import type { Locale } from '../shared/i18n.ts'
import { demoHref } from '../shared/playground.ts'
import type { DocGroupId, DocPage, ExampleFile } from './catalog.ts'

export const docGroupsByLocale: Record<Locale, ReadonlyArray<{ id: DocGroupId; label: string }>> = {
  zh: [
    { id: 'start', label: '入门与总览' },
    { id: 'guides', label: '核心指南' },
    { id: 'kits', label: '官方套件' },
    { id: 'reference', label: '参考与样例' }
  ],
  en: [
    { id: 'start', label: 'Getting Started' },
    { id: 'guides', label: 'Core Guides' },
    { id: 'kits', label: 'Official Kits' },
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
      description: '包架构、Presets 与自定义组件接入、MDX / MDC 双格式、流式会话与数学公式',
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
      path: 'README.zh-CN.md',
      description: '核心定位、文档导航、本地演示入口、Presets 最小接入与部署说明',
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
      description: '本地模拟对话、本机代理与浏览器 BYOK 配置、三套官方预设 Playground 说明',
      source: chatZh,
      related: [
        { label: 'AstraFoundry 对话', href: demoHref('astra', { chat: true }) },
        { label: 'Element Plus 对话', href: demoHref('element', { chat: true }) },
        { label: 'Reka UI 对话', href: demoHref('reka', { chat: true }) }
      ]
    },
    {
      id: 'presets',
      group: 'guides',
      title: 'UI 预设指南（Presets）',
      shortTitle: 'UI 预设指南',
      path: 'docs/presets.md',
      description: 'definePreset / presets 组合机制、dialects 选项与三大官方预设',
      source: presetsZh,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: 'Element Plus Demo', href: demoHref('element') },
        { label: 'Reka UI Demo', href: demoHref('reka') }
      ]
    },
    {
      id: 'components',
      group: 'guides',
      title: '组件注册与 UI 库适配',
      shortTitle: '组件与 UI 库适配',
      path: 'docs/components.md',
      description: 'ComponentContract、Shape 校验、第三方库映射、useComponents、热换库与降级文案',
      source: componentsZh,
      related: [
        { label: 'Reka UI 热换库示例', href: demoHref('reka') },
        { label: 'Element Plus 注册示例', href: demoHref('element') }
      ]
    },
    {
      id: 'compiler',
      group: 'guides',
      title: '编译期契约提取（Compiler）',
      shortTitle: '编译期契约提取',
      path: 'docs/compiler.md',
      description: '@intelligent-md/compiler Vite 插件、Vue / React 提取规则与 @imd-* JSDoc 注解',
      source: compilerZh
    },
    {
      id: 'markdown',
      group: 'guides',
      title: '内置布局、Markdown 方言与元素路由',
      shortTitle: '布局、方言与路由',
      path: 'docs/markdown.md',
      description: '内置响应式 layouts、可选 dialects 方言开关、图片策略与 14 个原生 markdown 元素路由',
      source: markdownZh,
      related: [
        { label: 'Reka UI 内置布局', href: demoHref('reka', { example: 'layout' }) },
        { label: 'AstraFoundry 博客路由', href: demoHref('astra', { example: 'blog' }) }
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
      description: '标准 MDX v2/v3 与 @nuxtjs/mdc 导出、状态固化与基于预设的 React / Vue 博客适配层',
      source: blogPortabilityZh,
      related: [
        { label: 'AstraFoundry 博客移植', href: demoHref('astra', { example: 'blog' }) },
        { label: 'Element Plus 博客移植', href: demoHref('element', { example: 'blog' }) }
      ]
    },
    {
      id: 'function-plot',
      group: 'kits',
      title: '函数图套件（@intelligent-md/function-plot）',
      shortTitle: '函数图套件',
      path: 'docs/function-plot.md',
      description: '参数化交互函数图预设与 React / Vue 接入、安全表达式语法与 SVG 主题变量',
      source: functionPlotZh,
      related: [
        { label: 'AstraFoundry 二次函数', href: demoHref('astra', { example: 'quadratic' }) },
        { label: 'Reka UI 函数对比', href: demoHref('reka', { example: 'functions' }) }
      ]
    },
    {
      id: 'map',
      group: 'kits',
      title: '地图套件（@intelligent-md/map）',
      shortTitle: '地图套件',
      path: 'docs/map.md',
      description: '声明式 POI 标记与路线绘制、OSM / Google / Mapbox / 高德 / Apple 适配器与自定义 MapAdapter',
      source: mapZh,
      related: [
        { label: 'Reka UI 地图示例', href: demoHref('reka', { example: 'map' }) },
        { label: 'Element Plus 杭州行程', href: demoHref('element', { example: 'tour' }) }
      ]
    },
    {
      id: 'api',
      group: 'reference',
      title: 'API 参考',
      shortTitle: 'API 参考',
      path: 'docs/api.md',
      description: 'runtime、presets、dialects、react/blog、vue/blog、parser、compiler 与 core 完整公开签名',
      source: apiZh
    },
    {
      id: 'compatibility',
      group: 'reference',
      title: '语法兼容表',
      shortTitle: '语法兼容表',
      path: 'COMPATIBILITY.md',
      description: 'MDX / MDC 输入约定、可选方言、14 元素路由、解析额度与容错降级边界',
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
      description: 'Package architecture, Preset-first & custom setup, MDX / MDC switching, streaming sessions, and math',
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
      path: 'README.md',
      description: 'Core overview, doc map, local playgrounds, preset quick start, and Cloudflare deployment',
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
      description: 'Local mock chat, local proxy & browser BYOK setup, and all 3 official preset playgrounds',
      source: chatEn,
      related: [
        { label: 'AstraFoundry Chat', href: demoHref('astra', { chat: true }) },
        { label: 'Element Plus Chat', href: demoHref('element', { chat: true }) },
        { label: 'Reka UI Chat', href: demoHref('reka', { chat: true }) }
      ]
    },
    {
      id: 'presets',
      group: 'guides',
      title: 'UI Presets',
      shortTitle: 'UI Presets',
      path: 'docs/en/presets.md',
      description: 'definePreset / presets composition, dialects option, and official AstraFoundry, Element Plus, and Reka UI presets',
      source: presetsEn,
      related: [
        { label: 'AstraFoundry Demo', href: demoHref('astra') },
        { label: 'Element Plus Demo', href: demoHref('element') },
        { label: 'Reka UI Demo', href: demoHref('reka') }
      ]
    },
    {
      id: 'components',
      group: 'guides',
      title: 'Components & UI Libraries',
      shortTitle: 'Components & UI Libraries',
      path: 'docs/en/components.md',
      description: 'ComponentContract, Shape validation, third-party UI library mapping, useComponents, hot-swap, and fallbacks',
      source: componentsEn,
      related: [
        { label: 'Reka UI Hot-Swap Demo', href: demoHref('reka') },
        { label: 'Element Plus Registration', href: demoHref('element') }
      ]
    },
    {
      id: 'compiler',
      group: 'guides',
      title: 'Compile-Time Contracts (Compiler)',
      shortTitle: 'Compiler Extraction',
      path: 'docs/en/compiler.md',
      description: '@intelligent-md/compiler Vite plugin, Vue / React extraction rules, and @imd-* JSDoc annotations',
      source: compilerEn
    },
    {
      id: 'markdown',
      group: 'guides',
      title: 'Layouts, Dialects & Markdown Routing',
      shortTitle: 'Layouts, Dialects & Routing',
      path: 'docs/en/markdown.md',
      description: 'Built-in responsive layouts, opt-in dialects switch, image policy, and 14 native Markdown element routes',
      source: markdownEn,
      related: [
        { label: 'Reka UI Built-in Layouts', href: demoHref('reka', { example: 'layout' }) },
        { label: 'AstraFoundry Blog Routing', href: demoHref('astra', { example: 'blog' }) }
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
      description: 'Standard MDX v2/v3 & @nuxtjs/mdc export, frozen state, and preset-powered React / Vue blog adapters',
      source: blogPortabilityEn,
      related: [
        { label: 'AstraFoundry Blog Export', href: demoHref('astra', { example: 'blog' }) },
        { label: 'Element Plus Blog Export', href: demoHref('element', { example: 'blog' }) }
      ]
    },
    {
      id: 'function-plot',
      group: 'kits',
      title: 'Function Plot Kit',
      shortTitle: 'Function Plot Kit',
      path: 'docs/en/function-plot.md',
      description: 'Parametric interactive plots via preset or React / Vue adapters, safe expression syntax, and CSS theme variables',
      source: functionPlotEn,
      related: [
        { label: 'AstraFoundry Quadratic Plot', href: demoHref('astra', { example: 'quadratic' }) },
        { label: 'Reka UI Function Comparison', href: demoHref('reka', { example: 'functions' }) }
      ]
    },
    {
      id: 'map',
      group: 'kits',
      title: 'Map Kit',
      shortTitle: 'Map Kit',
      path: 'docs/en/map.md',
      description: 'Declarative POI markers & routes, OSM / Google / Mapbox / AMap / Apple Maps providers, and custom MapAdapter',
      source: mapEn,
      related: [
        { label: 'Reka UI Map Demo', href: demoHref('reka', { example: 'map' }) },
        { label: 'Element Plus Hangzhou Tour', href: demoHref('element', { example: 'tour' }) }
      ]
    },
    {
      id: 'api',
      group: 'reference',
      title: 'API Reference',
      shortTitle: 'API Reference',
      path: 'docs/en/api.md',
      description: 'Complete public signatures across runtime, presets, dialects, react/blog, vue/blog, parser, compiler, and core',
      source: apiEn
    },
    {
      id: 'compatibility',
      group: 'reference',
      title: 'Compatibility Matrix',
      shortTitle: 'Compatibility Matrix',
      path: 'docs/en/COMPATIBILITY.md',
      description: 'Declarative MDX / MDC input conventions, opt-in dialects, 14 element routes, limits, and degradation rules',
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
