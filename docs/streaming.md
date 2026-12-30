# 流式渲染、预览与容错

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [动作、服务与模型接入](actions-services.md) · [官方套件](kits.md) · [API 参考](api.md)

`intelligent-md` 面向大模型的逐块输出设计：在回复尚未结束时，已到达的正文、公式、布局和组件即可渲染与交互；单个标签残缺或单个组件抛错只会局部降级，不会阻塞整篇文档。

---

## 1. 流式预览策略（`preview`）

组件注册时的 `preview` 决定了它在**自身或祖先尚未闭合期间**的挂载行为：

| 配置 | 适用组件 | 行为 |
| --- | --- | --- |
| 省略（默认） | 不声明 `services` / `actions` / `requires` 的普通组件 | 注册层自动开启 `preview: true`：块容器与行内容器在开始标签 `>` 校验通过后立即挂载并流式展示子内容；已完整闭合的子控件在未闭合预览容器内按源码顺序立即挂载 |
| `preview: false` | 需要等待完整闭合标签或完全由骨架占位的组件 | 关闭预览；闭合前保留在 `Snapshot.placeholders`，流中断时未闭合容器回退为文本并尝试恢复后续顶层标题 |
| `preview: 'partial'` | 不声明外部副作用的组件 | 一旦开始标签名确认（如 `<Progress ` 或 `::progress{`），即可提前挂载同一实例并流式解析已闭合属性、`bind` 及未闭合字符串 / 数组 / 对象前缀，同时透传 `streaming: true` |
| `preview: { partial: true, atomic?, require? }` | 第三方组件或含不可拆字段（如数学表达式）的组件 | `require` 指定的属性路径尚未就绪前自动走 `placeholders` / `skeleton`，满足后再挂载并流式更新其余字段；`atomic` 指定的路径等待完整闭合后再提交 |
| `preview: { items: '<prop>' }` | 含必填对象数组属性的展示叶组件 | 仅在每个数组元素对象完整闭合并通过校验后逐条追加展示 |

### 安全边界保障
- **外部副作用隔离**：声明了 `services`、`actions` 或 `requires` 的组件（如 `Map`、`FeatureCard`）不允许开启 `preview`，在自身及所有祖先容器确认闭合前绝不挂载真实实例、绝不触发服务请求。
- **不污染共享状态与无误报**：组件处于 `streaming: true` 期间，解析器安全裁剪未闭合的行内公式（`$...$` / `\(...\)`）与半截转义/代理对；运行时不向 `session.state` 写入未确认的默认值、不触发 `INVALID_BINDING` 诊断闪烁（如 `min` 先于 `value` 到达时自动夹紧显示值），并在标签完整闭合后无缝落盘且保留节点 `key` 与组件实例。

### 感知流式状态：`useStreaming()`

组件内部可通过 `useStreaming()` 判断当前是否处于开始标签/属性流式输出阶段（例如在流式阶段隐藏复位按钮或展示局部占位）：

```tsx
// React：直接返回 boolean
import { useStreaming } from '@intelligent-md/react'

function MetricCard({ title }: { title?: string }) {
  const streaming = useStreaming()
  return <section data-streaming={streaming || undefined}>{title ?? '加载中…'}</section>
}
```

```ts
// Vue 3：返回 ComputedRef<boolean>
import { useStreaming } from '@intelligent-md/vue'

const streaming = useStreaming()
// 模板或渲染函数中读取 streaming.value
```

---

## 2. 骨架占位（`skeleton` 与 `Snapshot.placeholders`）

当组件尚未满足挂载条件（例如带 `services` / `actions` 的组件、`preview: false` 的组件，或 `preview.require` 尚未就绪的组件）时，解析器不会把半截标签泄漏为原文，而是在 `Snapshot.placeholders` 中记录其精确父路径、插入下标和经过权限过滤的安全属性。

宿主可以按两种粒度开启骨架占位：

1. **组件级骨架（推荐）**：在注册项中传入贴合该组件高度和形态的自定义骨架组件（接收已解析的安全展示属性作为 props），或设 `skeleton: true` 使用内置默认骨架，或设 `skeleton: false` 强制关闭：

```tsx
const FeatureCard: Registration = {
  component: FeatureCardView,
  skeleton: FeatureCardSkeleton, // 接收 { title, description, ... }
  services: ['media.resolve'],
  requires: { props: { image: ['media.resolve'] } },
  contract: { /* ... */ }
}
```

2. **渲染器级默认骨架**：仅在需要为所有待定非布局组件统一兜底时开启：

```tsx
// React
<IntelligentMarkdown session={session} skeleton={true} />
// 或传入自定义全局骨架组件（接收 { name, props, messages }）
<IntelligentMarkdown session={session} skeleton={CustomSkeleton} />
```

```vue
<!-- Vue 3 -->
<IntelligentMarkdown :session="session" :skeleton="true" />
```

> [!NOTE]
> 内置布局（`layout: true`）与 `component: null` 的注册项不会生成默认骨架。宿主可以通过 `runtime.replaceComponents(...)` 热替换 `skeleton` 实现。

点击下方示例右上角的**流式回放**，可原地观察开标签未闭合时的骨架占位与组件逐步就绪效果：

```mdx live title="流式预览与骨架占位"
<Card title="流式渲染演示">
<Alert title="部分属性流式就绪" tone="info">开标签闭合前即展示骨架，字段齐备后原地过渡为真组件。</Alert>
<ProgressBar label="加载进度" bind="streamDemo" value={76} tone="result" />
<Slider label="实时拖动" bind="streamDemo" />
</Card>
```

---

## 3. 文本与数学公式流式动效（`#text`/`#math` 与 `renderText`/`renderMath`）

渲染器分别提供文本与数学公式拦截入口，便于把正文逐字淡入与公式入场接入同一条时间轴，而无需修改 Markdown 解析树：

- **Vue 3**：使用 `#text="{ value }"` 与 `#math="{ tex, display, node }"` 作用域插槽
- **React**：传入 `renderText={(value: string) => ReactNode}` 与 `renderMath={(node: ReactNode, info: { tex: string; display: boolean }) => ReactNode}`

```tsx
<IntelligentMarkdown
  session={session}
  renderText={value => <AnimatedText value={value} />}
  renderMath={(node, { display }) => <AnimatedMath node={node} display={display} />}
/>
```

- `#text` / `renderText` 作用于正文文本节点、行内代码与代码块内容；
- `#math` / `renderMath` 作用于正文中的行内公式（`display: false`）与块级公式（`display: true`）；流式输出期间，解析器会自动暂扣行尾未闭合的行内 `$...`（在闭合 `$`、换行或 `finish()` 时立即释放），且 KaTeX 在首次加载后会同步缓存渲染，避免原文闪烁；
- 组件属性以及 `content: 'inline'` 控件标签内部不经过这两个入口，以免破坏组件自有结构。

### 接入动效时的两个常见坑

1. **React `<StrictMode>` 下共享时间轴的 `useLayoutEffect` 幂等保护**：同一批流式内容挂载时，`<StrictMode>` 会对整个新挂载子树执行「首轮挂载 → 模拟卸载 → 二次挂载」。如果逐字文本组件（如 `AnimatedText`）用 ref 跳过了二次入队、保留了较早的 `animation-delay`，而公式包装组件（如 `AnimatedMath`）在 cleanup 里清除了动画并在重挂载时重新向共享时间轴申请延迟，公式就会被排到同批后续文字之后，表现为「后面的文字已出现、前面的公式还空着」。应对一次性入场包装组件加 ref 幂等保护，且由 `animationend`/`animationcancel` 自行清理动画状态（参考 [playground/astra/document.tsx](../playground/astra/document.tsx)）。
2. **列表圆点与外层装饰提前悬空**：当模型高速突发输出时，逐字/公式的 `animation-delay` 只作用于内部子节点，外层 `<li>` 的 `::marker` 圆点（以及 `<blockquote>` 左边框、`<pre>`/`<code>` 背景块）会立刻以 `opacity: 1` 出现，形成「圆点先排一串、文字慢半拍」；流暂停在 `- ` 或行尾未闭合 `$...` 被暂扣时也会先出现空 `<li></li>`。建议在首个可见字符或公式拿到 `delay` 时，给尚未入场的祖先 `li` / `blockquote` / `pre` / `code` 同步挂上相同 `animation-delay` 的纯透明度淡入（不加 `filter: blur`，避免双重模糊或影响嵌套组件），并配合 CSS 对 `:is(li, blockquote):empty` 设 `opacity: 0`（参考 [playground/text-animation.ts](../playground/text-animation.ts) 与 [playground/blur-in.css](../playground/blur-in.css)）。

---

## 4. 展示属性容错（`recoverDisplayProps`）

大模型在生成 MDC 或包含 TeX 公式的 JSON 属性时，偶尔会遗漏冒号类型前缀（如把 `:xMin="-4"` 写成 `xMin=-4`）或漏转义反斜杠（如 `\frac`、`\Delta`、`\(x\)`）。

在连接大模型流式输出时，可在 `runtime.open(...)` 或 `parse(...)` 中显式开启 `recoverDisplayProps: true`（默认关闭）：

```ts
const session = runtime.open({
  documentId: 'chat-1',
  format: 'mdc',
  recoverDisplayProps: true
})
```

安全边界：
- **仅**对纯展示组件（无 `model`、`events`、`actions`、`services`、`requires`）的展示属性生效；
- 修复后依然执行完整的类型与约束校验，并记录 `RECOVERED_PROP` 警告与原始源码位置；
- `id`、`bind`、`action`、`args` 及交互/服务组件绝不参与自动修复。

---

## 5. 错误隔离、重试与诊断

### 单组件错误边界
Vue 渲染器通过 `onErrorCaptured`、React 渲染器通过独立 `ErrorBoundary` 包裹每一个自定义组件实例：
- 单个组件在 `encode`、渲染或挂载阶段抛错时，只清理该实例的订阅、动作和在途请求，并在原位展示回退文案与「重试」按钮；
- 周围正文和其他组件保持正常工作；单纯追加新段落不会自动重试失败组件；
- 点击「重试」只重建该失败实例并递增代次，成功后自动解除对应的 `RENDER_FAILED` / `INVALID_CONVERSION` 诊断。
- 若自定义布局覆写组件缺失或渲染失败，渲染器直接按原顺序保留并渲染其子内容。

> [!TIP] 原地体验局部容错
> 下方 `ProgressBar` 故意传入了越界值 `120`。点击右上角**源码**并将 `value={120}` 改为 `value={45}`，局部错误提示会立即消除，期间上下两个健康控件始终可用。

```mdx live title="局部错误隔离演示"
<Slider label="任务进度" bind="faultDemo" value={45} />
<ProgressBar label="越界测试" bind="faultDemo" value={120} />
<Meter label="健康控件不受影响" bind="faultDemo" />
```

### 监听诊断
- **实时回调**：在 `createIntelligentMD({ onDiagnostic })` 中接收 `{ documentId, revision, kind: 'added' | 'resolved', diagnostic }`。
- **当前快照**：通过 `session.getSnapshot().diagnostics` 读取当前所有未解除的诊断。
- **源码定位**：每条带 `range` 的诊断均以原始输入字符串的 UTF-16 码元左闭右开区间计，可直接 `source.slice(range.start, range.end)` 定位。

### 常见诊断码速查

| 诊断码 | 阶段 | 典型触发原因 | 恢复方式 |
| --- | --- | --- | --- |
| `UNCLOSED_COMPONENT` | `parse` | 流结束时组件缺少闭合标记 | 预览容器 `keep`，普通容器 `text` |
| `UNCLOSED_MATH` | `parse` | 块级公式缺少结束 `$$` | `text` |
| `UNKNOWN_COMPONENT` | `parse` | 文档中出现未注册标签 | 提取可读文本 `text` |
| `INVALID_PROP` / `DUPLICATE_PROP` | `parse` | 属性类型/范围不符或重复声明 | 有默认值回退 `default`，否则 `text` |
| `RECOVERED_PROP` | `parse` | `recoverDisplayProps: true` 自动修复了展示属性 | `default`（warning） |
| `DUPLICATE_ID` | `parse` | 重复声明组件 `id`（先确认者优先） | `text` |
| `INVALID_ACTION` / `UNKNOWN_TARGET` | `parse` / `action` | 动作名、参数不匹配或目标实例不存在 | `disable` |
| `INVALID_CONTENT` | `validate` | `none` 含子内容或 `inline` 含块级/交互子节点 | `text` |
| `UNAVAILABLE_COMPONENT` | `validate` | 组件注册为 `component: null` | `text` |
| `INVALID_BINDING` / `INVALID_EVENT` | `state` | 共享值越界或事件载荷不满足契约 | `disable` / `keep` |
| `INVALID_CONVERSION` / `RENDER_FAILED` | `render` | `encode`/`decode` 或视图渲染/挂载异常 | `retry` |
| `SERVICE_DENIED` / `SERVICE_TIMEOUT` / `INVALID_RESULT` / `SERVICE_FAILED` | `service` | 服务未授权、超时、返回不合 schema 或执行失败 | `keep` / `disable` |
| `INPUT_LIMIT` / `ATTRIBUTE_LIMIT` / `PENDING_LIMIT` / `INVALID_NESTING` | `parse` | 触发解析额度或嵌套深度上限 | `text` |

---

## 6. 解析额度（`limits`）

可在 `runtime.open({ limits })` 或 `parse({ limits })` 中配置解析保护上限（单位均为 UTF-16 码元，均须为正安全整数，`maxDepth <= 100`）：

| 字段 | 默认值 | 超限行为 |
| --- | ---: | --- |
| `maxInputLength` | `1,048,576` | 前缀按未结束输入解析，超出部分保留静态文字并报告 `INPUT_LIMIT` |
| `maxDepth` | `100` | 超深嵌套局部回退并报告 `INVALID_NESTING` |
| `maxAttributeLength` | `65,536` | 单个组件属性片段超长时回退并报告 `ATTRIBUTE_LIMIT` |
| `maxPendingLength` | `65,536` | 待定片段超长时暂作原文显示并报告 `PENDING_LIMIT` |
