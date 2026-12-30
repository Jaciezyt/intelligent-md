# intelligent-md

[English](README.md) | 简体中文

把流式生成的 Markdown 和声明式组件（MDX / MDC 子集）渲染成 **Vue 3** 或 **React 18 / 19** 页面。读者可以在回复结束前调节滑块、缩放地图、点击定位按钮；单个组件语法损坏或渲染异常时，周围正文与正常控件仍可继续交互。

当前为私有 pnpm 工作区源码（各包入口直接指向 TypeScript 源文件，尚未发布至 npm）。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [快速上手](docs/getting-started.md) | 包架构、Vue 3 / React 18+ 接入、MDX / MDC 切换、流式会话与数学公式 |
| [组件注册与 UI 库适配](docs/components.md) | `ComponentContract`、`Shape` 校验、第三方库映射、内置布局、`useComponents` 与热换库 |
| [流式渲染、预览与容错](docs/streaming.md) | 默认 `preview`、`partial` / `atomic` / `require`、骨架占位、逐字动效、错误边界与诊断码 |
| [状态、动作、服务与模型集成](docs/actions-services.md) | `bind` 联动、`id` / `action` 路由、外部服务权限与调度、`generatePrompt` 对接大模型 |
| [博客站无缝移植（MDX / MDC）](docs/blog-portability.md) | 标准 MDX v2/v3 与 `@nuxtjs/mdc` 导出、跨格式互转、静态固化与博客端轻量适配层 |
| [官方套件指南](docs/kits.md) | `@intelligent-md/function-plot` 与 `@intelligent-md/map` 的 Vue / React / SDK 接入 |
| [UI 预设指南（Presets）](docs/presets.md) | `definePreset` / `presets` 组合机制与 AstraFoundry / Element Plus / Reka UI 官方预设 |
| [API 参考](docs/api.md) | `core`、`parser`、`runtime`、`vue`、`react` 全部公开接口与类型签名 |
| [语法兼容表](COMPATIBILITY.md) | MDX / MDC 输入约定、解析额度与容错降级边界 |
| [Playground 与对话联调](docs/chat.md) | 本地模拟对话、连接 OpenAI 兼容接口与各演示页说明 |

## 运行演示

需要 Node.js 22.18.0 或更高版本与 pnpm 11.8.0。使用本地演示无需模型密钥或外部地名服务：

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

| 地址后缀 | 可以验证的行为 |
| --- | --- |
| `/` | 官网首页（React 19 + `@astrafoundry/design`）：内置实时交互式预览舞台、3 个现成 UI 库入口、快速接入代码与包架构总览 |
| `?docs` 或 `?docs=<slug>` | 在线文档中心（由 `@intelligent-md/react` 渲染仓库全部中英文文档）：内置全文搜索（`⌘K`）、目录大纲、站内锚点跳转与样例源码预览 |
| `?element` 或 `?element&chat` | [Element Plus Playground](docs/chat.md#element-plus-playground)：Vue 3 + Element Plus + Vue ECharts，17 个可编辑示例、精准骨架占位与多轮对话 |
| `?astra` 或 `?astra&chat` | [AstraFoundry Playground](docs/chat.md#astrafoundry-playground)：React 19 + `@astrafoundry/design/ui` + `@intelligent-md/function-plot/react`，9 个可编辑示例、明暗主题与多轮对话 |
| `?reka` 或 `?reka&chat` | [Reka UI Playground](docs/chat.md#reka-ui-playground)：Vue 3 + `reka-ui` + `@intelligent-md/function-plot` + Leaflet 默认加载 OpenStreetMap，支持[模型绘制 POI 和路线](docs/kits.md#让模型标记地点和绘制路线)与离线示意图切换，8 个可编辑示例、内置响应式布局与运行时热换库 |

## 最小接入

### Vue 3

```ts
import { createApp, defineComponent, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'

const AppSlider = defineComponent({
  props: { value: Number, label: String, min: Number, max: Number, step: Number },
  emits: ['change'],
  setup(props, { emit }) {
    return () => h('input', {
      type: 'range', 'aria-label': props.label, value: props.value,
      min: props.min, max: props.max, step: props.step,
      onInput: (e: Event) => emit('change', (e.target as HTMLInputElement).valueAsNumber)
    })
  }
})

const runtime = createIntelligentMD({ components: { Slider: AppSlider } })
const session = runtime.open({ format: 'mdx', documentId: 'tour', initialState: { zoom: 8 } })
createApp({ render: () => h(IntelligentMarkdown, { session }) }).mount('main')

session.append('## 杭州一日游\n\n<Slider label="缩放" bind="zoom" max={18} />')
session.finish()
```

### React 18 / 19

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import '@intelligent-md/react/math.css'

function AppSlider({ value = 0, label, min = 0, max = 100, step = 1, onChange }: {
  value?: number; label?: string; min?: number; max?: number; step?: number; onChange?: (n: number) => void
}) {
  return <input type="range" aria-label={label} value={value} min={min} max={max} step={step}
    onChange={e => onChange?.(e.currentTarget.valueAsNumber)} />
}

const runtime = createIntelligentMD({ components: { Slider: AppSlider } })
const session = runtime.open({ format: 'mdx', documentId: 'tour', initialState: { zoom: 8 } })
session.append('## 杭州一日游\n\n<Slider label="缩放" bind="zoom" max={18} />')
session.finish()

createRoot(document.querySelector('main')!).render(
  <StrictMode><IntelligentMarkdown session={session} /></StrictMode>
)
```

> 切换到 MDC 只需把 `format` 改为 `'mdc'`，标签写为 `'::slider{label="缩放" bind="zoom" :max="18"}\n::'`。页面或组件卸载时请由会话拥有者调用 `session.dispose()`。完整接入示例见 [docs/getting-started.md](docs/getting-started.md)。

## 仓库目录

| 路径 | 说明 |
| --- | --- |
| `packages/core` | 契约、语义树、诊断类型与校验原语（无框架、无 DOM 依赖） |
| `packages/parser` | Markdown / MDX / MDC 增量解析、流式预览与容错恢复 |
| `packages/runtime` | 注册表、会话、共享状态、动作路由、服务调度与 `generatePrompt` |
| `packages/compiler` | 编译期契约自动提取与 Vite 插件（`@intelligent-md/compiler` / `@intelligent-md/compiler/vite`） |
| `packages/vue` | Vue 3 渲染器（`@intelligent-md/vue`） |
| `packages/react` | React 18/19 渲染器（`@intelligent-md/react`） |
| `kits/map` | 可选地图套件（`@intelligent-md/map`，Vue 与 React 共用 [Google、Mapbox、OSM、高德与 Apple 地图适配器](docs/kits.md#接入第三方地图)） |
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
pnpm run build:playground
pnpm run preview
```

已有 Chromium 时可设置 `CHROMIUM_PATH` 指向可执行文件并跳过浏览器安装。`check` 包含类型检查、ESLint、无 DOM 测试与 Vue/React jsdom 测试；浏览器验收与性能基准需单独运行。
