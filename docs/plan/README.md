# intelligent-md 设计与实施计划

**Web 首版 · M0–M4 已实现**　让模型输出 Markdown 和少量声明式组件，宿主决定用什么 UI 库、哪些服务可以调用。切换滑块的实现不应重置地图，写坏一个按钮也不应影响后面的行程。

[快速接入](../../README.md) · [兼容表](../../COMPATIBILITY.md) · [验收与回退](release.md) · [性能基线](benchmark.md)

从 [产品计划与首版范围](PLAN.md) 开始。这里记录接口、验收数据和实现顺序。运行 `pnpm run dev`，在演示页选择「内置布局」，可切换 MDX 与 MDC 并查看组件契约 JSON。文中的 TypeScript 示例省略了导入和宿主已有的对象。

## 接入只需要两张表

- `components` 按文档标签名注册组件。`Card: AppCard` 直接使用已有卡片。滑块可增加字段映射，地图可增加动作和服务依赖。
- `services` 按名称提供查询等外部能力。不需要外部能力时可以省略整张表。

`<Slider bind="zoom" />` 中，`Slider` 决定显示哪个组件，`bind="zoom"` 决定读写哪个会话值。更换 UI 库只改 `components.Slider`，行程原文和已有状态保持不变。

## 按任务阅读

- **接入现有 UI 库**　先看 [组件注册](05-components.md) 中的直接注册、字段映射和包装控件，再看 [Vue](06-vue.md) 如何把控件事件传回文档。只渲染普通控件时可以跳过实例动作和服务。
- **接入地图、图表或编辑器**　在组件注册项中声明 [实例动作](07-component-actions.md)，按需注入 [外部服务](08-services.md)。[地图案例](09-map.md) 从首次挂载讲到取消请求和清理实例。
- **评估新平台**　看 [Web 首版与原生适配](14-platforms.md)，区分更换 UI 库、增加 Web 渲染器和接入原生框架各自的工作量。原生适配尚未排期。
- **验证首版行为**　从[同一行程的两份输入和一份输出](examples/README.md)开始，按[演示脚本](12-playground.md)复现流式更新、换库和异步交互。按[回归矩阵](13-testing.md)检查错误隔离。

## 模块索引

| 设计文档 | 负责解决的问题 | 首次验收 |
| --- | --- | --- |
| [01 核心协议](01-core.md) | 哪些数据能序列化，名称、类型、位置和组件契约如何表示 | M0 |
| [02 Markdown、MDX 与 MDC](02-parser.md) | 如何识别组件、保留正文，将两套语法转换成同一棵树 | M0 |
| [03 流式处理](03-streaming.md) | 哪些内容可以立即挂载，后续分块如何复用已有节点 | M2 |
| [04 运行时](04-runtime.md) | 注册、文档会话、共享状态、动作路由和销毁 | M1–M3 |
| [05 组件注册与 UI 库复用](05-components.md) | 从直接映射到属性转换、组合控件及运行时切换 | M1 |
| [06 Vue 渲染器](06-vue.md) | 快照订阅、组件身份、默认插槽、焦点和错误隔离 | M1 |
| [07 组件动作与生命周期](07-component-actions.md) | 如何声明能力、管理实例、对外暴露有限的动作 | M3 |
| [08 宿主服务](08-services.md) | 如何授权、校验、取消、超时和处理乱序响应 | M3 |
| [09 地图组件](09-map.md) | 滑块、地图、定位按钮和地名查询怎样配合 | M3 |
| [10 模型输入](10-prompt.md) | 从当前注册表导出字段类型、约束和动作参数的 JSON | M4 |
| [11 局部容错](11-recovery.md) | 如何隔离错误、找回后文、报告问题和恢复交互 | M0–M4 |
| [12 演示应用](12-playground.md) | 如何无密钥重现交互、切换组件库和模拟故障 | M3–M4 |
| [13 测试与发布](13-testing.md) | 如何判断每个阶段完成，保留哪些测试和性能证据 | M0–M4 |
| [14 Web 首版与原生适配](14-platforms.md) | 哪些语义跨平台保持一致，哪些视图和服务需要按平台实现 | Web 随 M0–M4 验收，原生待评估 |
| [15 内置布局](15-layout.md) | 在组件内部排列内容、按宽度调整列数、处理错误属性 | M3.5 |

## 一份文档的生命周期

```ts
const runtime = createIntelligentMD({
  components: { ...controls, Map: mapComponent },
  services: { geocode },
  onDiagnostic
})

const session = runtime.open({
  documentId: 'tour',
  format: 'mdx',
  initialState: { zoom: 8 }
})

for await (const chunk of responseText) session.append(chunk)
session.finish()
```

这里沿用 [总计划第 3 节](PLAN.md) 中的 `controls`、`mapComponent` 和 `geocode`。宿主在读取第一段文本前把 `session` 交给视图。`finish()` 只结束输入，用户仍能缩放地图。离开页面时，拥有该会话的宿主调用 `session.dispose()`。调用 `runtime.generatePrompt({ format: 'mdx', documentId: 'tour' })` 获取[模型输入 JSON](10-prompt.md)。切换到 MDC 时，导出与打开会话都使用 `format: 'mdc'`。

```text
宿主注册表 ──→ 可用组件契约 ──→ 模型输入 JSON
                     ↓
文本流 → 语法适配器 → 文档树 → 会话快照 → Vue → 已注册组件
                               ↑                 │
                               └── 状态与事件 ←───┘
组件实例 → 宿主授权的服务 → 校验结果 → 当前实例更新
```

**平台边界**　首版只交付 Web，已提供 Vue 3 渲染器。核心协议、解析器和会话逻辑可在无 DOM 环境运行。UI 库、样式、浏览器事件和地图实例由渲染器和对应组件管理。文档编号表示阅读顺序。

## 首版模块如何落到工程中

| 工程路径 | 放入的能力 | 主要依赖 |
| --- | --- | --- |
| `packages/core` | 契约、语义树、诊断类型和字面量校验 | 无框架依赖 |
| `packages/parser` | Markdown 转换、MDX 与 MDC 适配器、分块识别和语法恢复 | core、`mdast-util-from-markdown` |
| `packages/runtime` | 会话、匹配、状态、动作、服务调度和契约导出 | core、parser |
| `packages/vue` | Vue 视图、属性及事件转换、组件实例上下文 | runtime、Vue |
| `packages/components/` | 可选的滑块适配、地图契约与视图 | 对应渲染器、UI 库或 SDK |
| `playground/scenario.ts`、`packages/runtime/src/services.ts` | 示例地名查询与通用服务调度 | 服务契约及宿主数据源 |
| `playground/`、`tests/` | 交互演示、故障注入、跨模块回归 | 需要验收的模块 |

运行时从同一份契约导出模型输入并校验生成结果。首版的编译工作止于语法归一化和契约校验，不引入通用 JavaScript 执行器。以后若增加 React Web 渲染器，可沿用 TypeScript 会话实现。若接入原生框架，优先复用语义树、组件契约和验收样例，再按宿主环境评估运行时代码能否复用。

**规划约定**　公开接口以各工作区的导出类型为准，跨模块错误行为以 [局部容错](11-recovery.md) 为准。变更语法时同步更新示例和期望树，变更运行行为时同步更新验收用例。
