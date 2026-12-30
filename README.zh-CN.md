# intelligent-md

[English](README.md) | 简体中文

把流式生成的 Markdown 和声明式组件（MDX / MDC 子集）渲染成 **Vue 3** 或 **React 18 / 19** 页面。读者可以在回复结束前调节滑块、缩放地图、点击定位按钮；单个组件语法损坏或渲染异常时，周围正文与正常控件仍可继续交互。

当前为私有 pnpm 工作区源码（各包入口直接指向 TypeScript 源文件，尚未发布至 npm）。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [快速上手](docs/getting-started.md) | 包架构、Vue 3 / React 18+ 预设与自定义接入、MDX / MDC 切换、流式会话与数学公式 |
| [UI 预设指南（Presets）](docs/presets.md) | `definePreset` / `presets` 组合机制与 AstraFoundry / Element Plus / Reka UI 官方预设 |
| [组件注册与 UI 库适配](docs/components.md) | `ComponentContract`、`Shape` 校验、第三方库映射、内置布局、`useComponents` 与热换库 |
| [编译期契约提取（Compiler）](docs/compiler.md) | `@intelligent-md/compiler` 与 Vite 插件从 TypeScript 类型自动提取组件契约 |
| [Markdown 方言与原生元素路由](docs/markdown.md) | GFM、数学公式、提示块（Callout）方言、代码块与原生 Markdown 元素路由 |
| [流式渲染、预览与容错](docs/streaming.md) | 默认 `preview`、`partial` / `atomic` / `require`、骨架占位、逐字动效、错误边界与诊断码 |
| [状态、动作、服务与模型集成](docs/actions-services.md) | `bind` 联动、`id` / `action` 路由、外部服务权限与调度、`generatePrompt` 对接大模型 |
| [博客站无缝移植（MDX / MDC）](docs/blog-portability.md) | 标准 MDX v2/v3 与 `@nuxtjs/mdc` 导出、跨格式互转、静态固化与博客端轻量适配层 |
| [函数图套件（Function Plot）](docs/function-plot.md) | `@intelligent-md/function-plot` 在 React / Vue 3 中的接入、安全表达式引擎与 SVG 主题 |
| [地图套件（Map）](docs/map.md) | `@intelligent-md/map` 的模型标记路线与第三方地图 SDK 适配 |
| [API 参考](docs/api.md) | `core`、`parser`、`runtime`、`compiler`、`vue`、`react` 全部公开接口与类型签名 |
| [语法兼容表](COMPATIBILITY.md) | MDX / MDC 输入约定、解析额度与容错降级边界 |
| [Playground 与对话联调](docs/chat.md) | 本地模拟对话、连接 OpenAI 兼容接口与各演示页说明 |
| [标准样例集](docs/examples/README.md) | 双格式标准输入、期望语义树与故障恢复测试样例 |

## 运行演示

需要 Node.js 22.18.0 或更高版本与 pnpm 11.8.0。使用本地演示无需模型密钥或外部地名服务：

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

| 地址后缀 | 可以验证的行为 |
| --- | --- |
| `/` | 官网首页（React 19 + `@astrafoundry/design`）：内置实时交互式预览舞台、3 个现成 UI 库入口、快速接入代码与包架构总览 |
| `?docs` 或 `?docs=<slug>` | 在线文档中心（由 `@intelligent-md/react` 渲染中英文双语文档，支持 `?lang=en`/`?lang=zh`）：内置全文检索（`⌘K`）、目录大纲、内联 `mdx live` / `mdc live` 交互沙盒、Markdown 提示块方言与样例源码预览 |
| `?element` 或 `?element&chat` | [Element Plus Playground](docs/chat.md#element-plus-playground-element)：Vue 3 + Element Plus + Vue ECharts，18 个可编辑示例（含博客移植）、精准骨架占位与多轮对话 |
| `?astra` 或 `?astra&chat` | [AstraFoundry Playground](docs/chat.md#astrafoundry-playground-astra)：React 19 + `@astrafoundry/design/ui` + `@intelligent-md/function-plot/react`，10 个可编辑示例（含博客移植）、明暗主题与多轮对话 |
| `?reka` 或 `?reka&chat` | [Reka UI Playground](docs/chat.md#reka-ui-playground-reka)：Vue 3 + `reka-ui` + `@intelligent-md/function-plot` + Leaflet 默认加载 OpenStreetMap，支持[模型绘制 POI 和路线](docs/map.md#让模型标记地点和绘制路线)与离线示意图切换，8 个可编辑示例、内置响应式布局与运行时热换库 |

## 最小接入

### Vue 3（`presetElementPlus`）

```ts
import { createApp, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({ presets: [presetElementPlus()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## 阅读计划\n\n<ProgressBar bind="p" label="阅读进度" value={65} />\n<Slider bind="p" label="阅读进度" />')
session.finish()

createApp({ render: () => h(IntelligentMarkdown, { session }) }).mount('main')
```

### React 19（`presetAstra`）

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({ presets: [presetAstra()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## 阅读计划\n\n<ProgressBar bind="p" label="阅读进度" value={65} />\n<Slider bind="p" label="阅读进度" />')
session.finish()

createRoot(document.querySelector('main')!).render(
  <StrictMode><IntelligentMarkdown session={session} /></StrictMode>
)
```

> 如需注册裸自定义组件或切换到 MDC（`format: 'mdc'`，写为 `::progress-bar` / `::slider`），请参见[快速上手](docs/getting-started.md)与[组件注册](docs/components.md)。页面或组件卸载时请由会话拥有者调用 `session.dispose()`。

## 仓库目录

| 路径 | 说明 |
| --- | --- |
| `packages/core` | 契约、语义树、诊断类型与校验原语（无框架、无 DOM 依赖） |
| `packages/parser` | Markdown / MDX / MDC 增量解析、流式预览与容错恢复 |
| `packages/runtime` | 注册表、会话、共享状态、动作路由、服务调度与 `generatePrompt` |
| `packages/compiler` | 编译期契约自动提取与 Vite 插件（`@intelligent-md/compiler` / `@intelligent-md/compiler/vite`） |
| `packages/vue` | Vue 3 渲染器（`@intelligent-md/vue`） |
| `packages/react` | React 18/19 渲染器（`@intelligent-md/react`） |
| `kits/map` | 可选地图套件（`@intelligent-md/map`，Vue 与 React 共用 [Google、Mapbox、OSM、高德与 Apple 地图适配器](docs/map.md#接入第三方地图)） |
| `kits/function-plot` | 可选通用函数图套件（`@intelligent-md/function-plot`，提供 Vue 与 React 入口） |
| `presets/astra`、`presets/element-plus`、`presets/reka` | 官方 UI 预设包（`@intelligent-md/preset-astra`、`@intelligent-md/preset-element-plus`、`@intelligent-md/preset-reka`） |
| `docs/examples` | 双格式标准输入、期望语义树与故障恢复样例（[说明](docs/examples/README.md)） |
| `playground/`、`tests/` | 官网与三套现成 UI 库演示（Element Plus / AstraFoundry / Reka UI）、单元测试与 Playwright 浏览器验收 |

## 检查与构建

```sh
pnpm run check
pnpm exec playwright install chromium
pnpm run test:browser
pnpm run benchmark
pnpm run build
pnpm run build:playground
pnpm run preview
```

已有 Chromium 时可设置 `CHROMIUM_PATH` 指向可执行文件并跳过浏览器安装。`check` 包含类型检查、ESLint、无 DOM 测试与 Vue/React jsdom 测试；`pnpm run build` 通过 `wrangler.jsonc` 将静态资源构建到 `dist/`（用于 Cloudflare Workers），`pnpm run build:playground` 与 `pnpm run preview` 用于本地构建与预览。
