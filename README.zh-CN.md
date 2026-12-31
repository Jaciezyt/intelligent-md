![intelligent-md](docs/assets/logo.svg)

# intelligent-md

[English](README.md) | 简体中文

将流式生成的 Markdown 与声明式组件（MDX / MDC 子集）渲染为 **Vue 3** 或 **React 18 / 19** 交互页面，直接接入你现有的 UI 组件库。回复尚未结束即可操作控件；单个组件语法损坏或渲染异常时，故障隔离在当前节点内，不影响周围正文与正常控件。

![intelligent-md 流式 MDX 预览](docs/assets/readme-hero.gif)

> 当前为私有 pnpm 工作区源码（各包入口直接指向 TypeScript 源文件，尚未发布至 npm）。

## 核心特性

- **接入现有 UI 库** — 声明式属性/事件契约，内置 [AstraFoundry](docs/presets.md) 与 [Ant Design](docs/presets.md)（React）、[Element Plus](docs/presets.md) 与 [Nuxt UI](docs/presets.md)（Vue 3）官方预设、按需 `/charts` 图表扩展（ECharts、Ant Design Charts、TanStack Charts），以及 [函数图](docs/function-plot.md) 与 [地图](docs/map.md) 套件。
- **流式优先与局部容错** — 支持 `partial` 渐进预览、等高骨架占位与单节点错误恢复，不破坏页面阅读。
- **状态联动与模型契约** — `bind` 双向状态同步、契约校验的动作与服务调用、MDX / MDC 双格式与 `generatePrompt()` JSON Schema 导出。
- **博客无缝移植** — 可直接导出为标准 MDX v2/v3 或 `@nuxtjs/mdc`，无需重写文档语法。

## 快速示例

```tsx
import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({ presets: [presetAstra()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## 阅读计划\n\n<ProgressBar bind="p" label="阅读进度" value={65} />\n<Slider bind="p" label="阅读进度" />')
session.finish()

createRoot(document.querySelector('main')!).render(<IntelligentMarkdown session={session} />)
```

Vue 3（`presetElementPlus`）、自定义组件、MDC 语法（`format: 'mdc'`）、包架构与会话销毁（`session.dispose()`）请见[快速上手](docs/getting-started.md)。

## 本地运行

需要 Node.js >= 22.18 与 pnpm 11.8（本地演示无需模型 API 密钥）：

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

- `/` — 官网首页与实时交互预览舞台
- `?docs` — 双语在线文档中心（含内联交互沙盒）
- `?astra` / `?element` / `?antd` / `?nuxt-ui` — AstraFoundry、Element Plus、Ant Design 与 Nuxt UI 交互式 Playground（附加 `&chat` 进入对话模式，详见 [Playground 与对话联调](docs/chat.md)）
- `?charts` — Charts 跨库对比 Playground，在同一份 MDX / MDC 文档上实时切换 Element Plus（ECharts）、Ant Design Charts 与 Nuxt UI（TanStack Charts）

## 文档导航

- **入门与参考**：[快速上手](docs/getting-started.md) · [Playground 与对话联调](docs/chat.md) · [API 参考](docs/api.md) · [语法兼容表](COMPATIBILITY.md)
- **核心指南**：[UI 预设](docs/presets.md) · [组件与 UI 库](docs/components.md) · [编译期提取](docs/compiler.md) · [Markdown 与布局](docs/markdown.md) · [流式与容错](docs/streaming.md) · [状态、动作与服务](docs/actions-services.md) · [博客移植](docs/blog-portability.md)
- **套件与样例**：[函数图套件](docs/function-plot.md) · [地图套件](docs/map.md) · [标准样例集](docs/examples/README.md)

## 开发与校验

```sh
pnpm run check        # 类型检查、ESLint、单元测试与 jsdom 测试
pnpm run test:browser # Playwright 浏览器测试（可设 CHROMIUM_PATH 跳过安装）
pnpm run build        # 构建静态产物至 dist/
```
