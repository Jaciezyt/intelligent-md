# Playground 官网与多轮对话联调

[项目入口](../README.zh-CN.md) · [官网首页](../playground/site/main.tsx) · [Element Plus](../playground/element/main.ts) · [AstraFoundry](../playground/astra/main.tsx) · [服务端代理](../playground/shared/server.ts)

两个 Playground 均使用[官方 UI 预设](presets.md)，开启 `optional: true`、`layouts: true` 并单独接入 `FunctionPlot`，对齐中英双语、明暗主题、双格式流式回放、模型对话（本机代理 / BYOK）与博客导出。React 示例额外提供阅读计划专用的 `SetValueButton` 与原生 `<img>` 图片 fallback。

## 启动方式与模型对话模式

在工作区根目录运行 `pnpm install --frozen-lockfile`，然后选择启动方式：

| 启动方式 | 对话数据来源 | 是否连接外部模型 |
| --- | --- | --- |
| `pnpm dev:chat` | 临时回环端口上的 HTTP 兼容端点，按话题返回预设 SSE，标有「本地模拟」 | 否，忽略外部模型配置 |
| `pnpm dev`（已配置 `.env.local`） | 通过 Vite 本机开发代理 `/api/chat` 请求所配置模型（密钥不进入浏览器） | 会在点击发送后调用配置的接口 |
| `pnpm dev`（未配置模型）或静态构建 `pnpm preview` | 1. 两套 UI 库示例均可本地编辑与流式回放<br>2. 切换到「模型对话」时可填写自己的 OpenAI 兼容接口凭据（BYOK），从浏览器直连 | 仅在用户主动填写并发送时直连目标地址 |

## 官网首页 (`/`)

访问根路径 `/` 进入官网首页（[playground/site/main.tsx](../playground/site/main.tsx)），基于 `@astrafoundry/design` 构建，提供：

- **交互式实时预览舞台**：可切换「交互函数图」「双向状态联动」「局部容错恢复」与 `MDX / MDC`，直接编辑源码或流式回放。
- **两套现成 UI 库入口卡片**：一键进入 Element Plus 或 AstraFoundry 的编辑模式与对话模式。
- **核心能力、快速接入代码与包架构表**：内置代码一键复制与明暗主题切换。

## 在线文档中心 (`?docs`)

访问 `?docs` 或 `?docs=<slug>`（如 `?docs=components`、`?docs=api`、`?docs=streaming#4-展示属性容错recoverdisplayprops`）进入在线文档中心，直接由 `@intelligent-md/react` 渲染中英文双语文档（支持 `?lang=en` / `?lang=zh` 切换，覆盖 `README.md`、`docs/*.md`、`docs/en/*.md`、`COMPATIBILITY.md` 与 `docs/examples/`），内置内联 `mdx live` / `mdc live` 交互沙盒、Markdown 提示块（Callout）方言渲染、`⌘K` 全文检索、右侧本页目录、站内相对链接与锚点无缝跳转、样例源码抽屉以及明暗主题切换。

## Element Plus Playground (`?element`)

[Element Plus Playground](../playground/element/main.ts) 纯粹由 `@intelligent-md/preset-element-plus`（`optional: true`、`layouts: true`）与 `@intelligent-md/function-plot` 组装，支持中英双语切换与浅色/深色主题切换，包含 14 个双格式示例：

| 分组 | 示例 | 地址中的 `example` 参数 |
| --- | --- | --- |
| 基础示例 | 阅读计划、项目周报、杭州行程、体验反馈 | `reading`、`report`、`itinerary`、`feedback` |
| 对话示例 | 指标卡、飞机对比、航站楼、数学证明、二次函数、函数对比 | `metrics`、`aircraft`、`terminal`、`proof`、`quadratic`、`functions` |
| 文档示例 | 流式行程、内置布局、局部容错、博客移植 | `stream`、`layout`、`recovery`、`blog` |

内置等高骨架占位、部分属性流式预览与 `FunctionPlot` 参数化函数图。

## AstraFoundry Playground (`?astra`)

[AstraFoundry Playground](../playground/astra/main.tsx) 使用 React 19、`@intelligent-md/preset-astra`（开启 `layouts: true` 内置响应式布局）、`@astrafoundry/design/ui` 与 `@intelligent-md/function-plot/react`，支持中英双语切换与明暗主题切换，并在 Playground 中提供原生 `<img>` 图片 fallback，包含 13 个可编辑示例：

- 交互与布局：`reading`、`dashboard`、`feedback`、`tour`、`layout`、`stream`、`recovery`、`blog`
- 图文画廊（原生 `<img>` fallback）：`aircraft`、`terminal`、`proof`
- 参数化通用函数图：`quadratic`、`functions`

## 对话模型接入：本机代理 vs 浏览器 BYOK

两个 Playground 共用 [playground/shared/prompt.ts](../playground/shared/prompt.ts) 构建系统提示与组件契约 JSON：

1. **本机代理（本地开发推荐）**：将根目录 [.env.example](../.env.example) 复制为 `.env.local`，填写 `OPENAI_BASE_URL`、`OPENAI_MODEL`、`OPENAI_API_KEY` 后重启 `pnpm dev`。密钥只在 Vite 开发服务端读取，绝不下发至浏览器。
   ```dotenv
   OPENAI_BASE_URL=http://127.0.0.1:8000/v1
   OPENAI_MODEL=your-local-model
   OPENAI_API_KEY=
   ```
2. **浏览器自定义凭据（BYOK，静态部署可用）**：未检测到本机代理时，对话页展示凭据表单，支持填入任意允许浏览器 CORS 的 OpenAI 兼容接口（内置 OpenAI、DeepSeek、OpenRouter、本地 Ollama 快捷预设）。密钥默认仅保存在当前内存，勾选后最多写入 `sessionStorage`（关闭标签页自动清除），请求直接由浏览器发往用户填写的地址。

## 查看实际 Prompt 与组件契约

- 在任意 UI 库 Playground 的工具栏点击「组件契约」即可查看当前格式下 `runtime.generatePrompt()` 输出的严格 JSON Schema。
- 对话模式下，每轮回复均提供「实际 Prompt」和「MDX / MDC 原文」检查抽屉，支持一键复制完整 `messages` JSON。

## 验证

```sh
pnpm run check
pnpm run test:browser
pnpm run build
pnpm run build:playground
```

其中 `pnpm run build` 通过 `wrangler.jsonc` 将静态资源构建到 `dist/`（用于 Cloudflare Workers 部署），`pnpm run build:playground` 用于本地构建预览产物。
