# API 参考

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [流式与容错](streaming.md) · [动作、服务与模型接入](actions-services.md) · [官方套件](kits.md)

---

## `@intelligent-md/runtime`

### `createIntelligentMD(options?) => Runtime`

创建文档运行时实例（可跨多个会话复用）。

```ts
type CreateOptions = {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes                                           // 将原生 hr/img/table/a/blockquote/callout/kbd/mark/code 路由到已绑定组件
  layouts?: boolean                                                   // 默认 true
  images?: ImagePolicy                                                // 默认 true；支持 false 或 (url, info) => string | boolean | null | undefined
  dialects?: DialectsConfig                                           // 可选 Markdown 方言开关（boolean 或逐项控制 githubAlerts/obsidianCallouts/containers/mkdocs/boldCallouts/kbd/mark/codeMeta）
  services?: Services
  authorize?: (service: string, component: string, documentId: string) => boolean
  timeoutMs?: number                                                  // 默认 10000
  maxActive?: number                                                  // 默认 32
  onDiagnostic?: (event: DiagnosticEvent) => void
}
```

### `Runtime`

| 方法 / 属性 | 签名 | 说明 |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | 当前注册表归一化后的只读契约数组 |
| `open(options)` | `(options: OpenOptions) => Session` | 打开一份独立的流式文档会话 |
| `generatePrompt(options)` | `({ format, documentId?, mode?, frontmatter? }) => string` | 导出当前权限下可供大模型使用的紧凑契约 JSON（支持 `'interactive'` / `'static'` 与 Frontmatter 提示） |
| `exportDocument(options)` | `(options: ExportDocumentOptions) => ConvertResult` | 解析、可选修复并序列化为标准 `.mdx` / `.mdc`（支持跨格式互转、静态固化、imports 与组件重映射） |
| `replaceComponents(next)` | `(next: ComponentRegistry) => void` | 原子热替换组件实现（逻辑契约须保持一致） |
| `refreshPermissions()` | `() => void` | 重算服务授权，中止失权请求并刷新所有活跃会话 |
| `activeRequests()` | `() => number` | 返回当前在途外部服务请求数 |

### `OpenOptions` & `Session`

```ts
type OpenOptions = {
  documentId: string
  format: 'mdx' | 'mdc'
  initialState?: Record<string, Json>
  limits?: ParseLimits
  recoverDisplayProps?: boolean // 默认 false
  images?: ImagePolicy          // 默认继承 runtime.images（默认 true）
  dialects?: DialectsConfig     // 默认继承 runtime.dialects（支持单会话覆写）
}
```

| `Session` 方法 / 属性 | 签名 | 说明 |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | 会话关联的契约集合 |
| `append(chunk)` | `(chunk: string) => void \| 'SESSION_FINISHED' \| 'SESSION_DISPOSED'` | 追加解码后的新增文本片段（微任务合批提交） |
| `flush()` | `() => void` | 立即同步解析并提交当前已追加缓冲 |
| `finish()` | `() => void` | 宣告输入结束并执行终态恢复，已挂载组件继续交互 |
| `getSnapshot()` | `() => Snapshot` | 获取当前只读冻结快照 |
| `export(options?)` | `(options?: SessionExportOptions) => string` | 从当前快照与实时状态导出标准 `.mdx` / `.mdc`（支持 `'static'` 状态固化与跨格式导出） |
| `subscribe(listener)` | `(listener: (next: Snapshot) => void) => () => void` | 订阅后续快照变更，返回取消订阅函数 |
| `setState(key, value)` | `(key: string, value: Json) => void` | 从宿主写入共享状态（自动执行全部绑定控件的约束校验） |
| `instances()` | `() => ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>` | 查询当前活跃组件实例 |
| `binding(name)` | `(name: string) => Binding` | 按规范组件名获取当前绑定项 |
| `connect(key, version)` | `(key: string, version: number) => InstanceContext` | 由渲染器或无界面宿主连接实例生命周期 |
| `dispose()` | `() => void` | 销毁会话、中止所有在途服务并释放全部实例 |

### `Snapshot` & `NodeInfo`

```ts
type Snapshot = Readonly<{
  revision: number
  inputVersion: number
  pending: readonly RangeInSource[]
  placeholders: readonly PendingPlaceholder[]
  phase: 'open' | 'finished' | 'disposed'
  tree: DocumentTree
  state: Record<string, Json>
  nodes: Record<string, NodeInfo>
  diagnostics: readonly Diagnostic[]
}>

type NodeInfo = {
  key: string
  version: number
  available: boolean
  props: Record<string, Json>
  disabled: boolean
  streaming?: true
}
```

### `InstanceContext`

```ts
type InstanceContext = {
  call(name: string, input: Json, options: { signal: AbortSignal; group?: string; output?: Shape }): Promise<Json>
  canCall(name: string): boolean
  handle(actionName: string, run: (input: Json) => void | Promise<void>): () => void
  emit(logicalEvent: string, payload: unknown): boolean
  report(code: 'INVALID_CONVERSION' | 'RENDER_FAILED', field?: string): void
  resolve(code: 'INVALID_CONVERSION' | 'RENDER_FAILED', field?: string): void
  dispose(): void
  onDispose(fn: () => void): void
}
```

---

## `@intelligent-md/react`

子入口：
- `@intelligent-md/react`：组件、Hooks 与类型
- `@intelligent-md/react/blog`：标准 MDX 博客适配层（`createMDXBlog`、`Stack`/`Row`/`Grid`/`Box`/`Spacer`/`Divider`、`blogLayouts`）
- `@intelligent-md/react/math.css`：本地 KaTeX 样式

### `<IntelligentMarkdown />`

```ts
type RenderText = (value: string) => ReactNode
type RenderMath = (node: ReactNode, info: { tex: string; display: boolean }) => ReactNode
type RenderImage = (info: { url: string; alt: string; title?: string }) => ReactNode

type IntelligentMarkdownProps = {
  session: Session
  ui?: UILibrary
  markdown?: MarkdownRoutes
  messages?: RendererMessages
  skeleton?: SkeletonOption            // boolean | ComponentType<SkeletonProps>
  renderText?: RenderText
  renderMath?: RenderMath
  renderImage?: RenderImage
}
```

### 导出函数与组件

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `IntelligentMarkdown` | `ComponentType<IntelligentMarkdownProps>` | 消费 `Session` 并渲染文档树 |
| `useInstanceContext()` | `() => InstanceContext` | 获取当前组件实例上下文（需在已挂载控件内调用） |
| `useStreaming()` | `() => boolean` | 当前组件是否正处于流式属性预览阶段 |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, ComponentType<LocalComponentProps>>>` | 在自定义 View 中获取宿主控件、私有 `ui` 与内置布局 |
| `MathFormula` | `({ tex, display? }) => JSX.Element` | KaTeX 数学公式组件 |
| `mathText(text)` | `(text: string) => ReactNode` | 将普通字符串中的 `$...$` 片段转为 `MathFormula` 节点 |

---

## `@intelligent-md/vue`

子入口：
- `@intelligent-md/vue`：组件、Composables 与类型
- `@intelligent-md/vue/blog`：标准 `@nuxtjs/mdc` / Nuxt Content 博客适配层（`createMDCBlog`、`Stack`/`Row`/`Grid`/`Box`/`Spacer`/`Divider`、`blogLayouts`）
- `@intelligent-md/vue/math.css`：本地 KaTeX 样式

### `<IntelligentMarkdown />`

Props：
- `session: Session`（必填）
- `ui?: UILibrary`
- `markdown?: MarkdownRoutes`
- `messages?: RendererMessages`
- `skeleton?: SkeletonOption`（`boolean | Component`）

Slots：
- `#text="{ value }"`：自定义正文文本、行内代码与代码块的渲染。
- `#math="{ tex, display, node }"`：自定义行内与块级数学公式节点的外层包装（如接入流式入场动效）。
- `#image="{ url, alt, title }"`：自定义 Markdown 图片 `![alt](url)` 的渲染（如接入图片灯箱、懒加载或框架 Image 组件）。

### 导出函数与组件

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `IntelligentMarkdown` | Vue `Component` | 消费 `Session` 并渲染文档树 |
| `useInstanceContext()` | `() => InstanceContext` | 获取当前组件实例上下文 |
| `useStreaming()` | `() => ComputedRef<boolean>` | 当前组件是否正处于流式属性预览阶段 |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, Component>>` | 在自定义 View 中获取宿主控件、私有 `ui` 与内置布局 |
| `MathFormula` | Vue `Component`（props：`tex: string`, `display?: boolean`） | KaTeX 数学公式组件 |
| `mathText(text)` | `(text: string) => VNodeChild` | 将普通字符串中的 `$...$` 片段转为 `MathFormula` VNode |

---

## `@intelligent-md/parser`

适合需要脱离运行时单独做静态解析、语法检查或服务端预处理的场景：

```ts
import { convert, parse, parseLimits, serialize } from '@intelligent-md/parser'

const result = parse({
  source,
  format: 'mdx',
  catalog: runtime.contracts,
  final: true,
  limits: { maxInputLength: 1_048_576 },
  recoverDisplayProps: false
})
// result: { tree, ranges, pending, placeholders, diagnostics }

const mdc = serialize(result.tree, { format: 'mdc', mode: 'static', catalog: runtime.contracts })
const converted = convert({ source, from: 'mdx', to: 'mdc', catalog: runtime.contracts, recoverDisplayProps: true })
```

---

## `@intelligent-md/compiler` 与 `@intelligent-md/compiler/vite`

编译期组件契约自动提取工具与 Vite 插件，根据 Vue SFC / Vue `defineComponent` / React TSX 与 `.d.ts` 类型声明自动生成并注入纯 JSON `contract`，并在不可用时输出诊断提示。

### Vite 插件

```ts
import { intelligentMDContracts } from '@intelligent-md/compiler/vite'

intelligentMDContracts({
  tsconfig?: string                              // 默认自动向上查找 tsconfig.json
  root?: string                                  // 默认使用 Vite config.root
  onUnavailable?: 'warn' | 'error' | 'silent'    // 不可用时的提示级别，默认 'warn'
  defaultContent?: 'none' | 'inline' | 'blocks'  // 插槽不确定时的兜底值，默认 'none'
  includeDescription?: boolean                   // 是否提取组件 JSDoc 摘要，默认 true
  warnPartial?: boolean                          // 是否提示被跳过的 prop/具名插槽等，默认 true
  include?: readonly (string | RegExp)[]
  exclude?: readonly (string | RegExp)[]
  onDiagnostic?: (diagnostic: ExtractDiagnostic) => void
})
```

### 编程接口（`@intelligent-md/compiler`）

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `createContractExtractor(options?)` | `(options?: CompilerOptions) => ContractExtractor` | 创建可复用增量提取器（提供 `transform`、`extractComponent`、`invalidate`、`dispose`） |
| `transformSource(filePath, code, options?)` | `(filePath: string, code: string, options?: CompilerOptions) => TransformResult` | 一次性扫描并改写单份模块源码中的 `createIntelligentMD` / `replaceComponents` |
| `extractComponentContract(filePath, exportName?, options?)` | `(filePath: string, exportName?: string, options?: CompilerOptions & { name?: string }) => ExtractComponentResult` | 提取指定组件导出的逻辑契约与诊断列表 |
| `formatDiagnostic(diagnostic)` | `(d: ExtractDiagnostic) => string` | 将 `ExtractDiagnostic` 格式化为可读控制台提示文本 |

常见诊断码：`CONTRACT_UNAVAILABLE`、`SPREAD_UNAVAILABLE`、`DYNAMIC_KEY_UNAVAILABLE`、`SFC_UNAVAILABLE`、`COMPILER_UNAVAILABLE`、`UNSUPPORTED_PROP_TYPE`、`RESERVED_PROP_SKIPPED`、`DUPLICATE_PROP_ALIAS`、`SLOTS_INDETERMINATE`、`NAMED_SLOTS_IGNORED`、`EVENT_NOT_SERIALIZABLE`、`CONVERTER_UNTYPED`、`INVALID_ANNOTATION`。

---

## `@intelligent-md/core`

无框架、无 DOM 的纯类型与校验原语：
- 类型：`Json`、`RangeInSource`、`ComponentNode`、`DocNode`、`DocumentTree`、`PendingPlaceholder`、`Diagnostic`、`DiagnosticEvent`、`Shape`、`PreviewConfig`、`ComponentContract`
- 函数与类：`ContractError`、`createCatalog(contracts)`、`assertShape(shape, path)`、`matches(shape, value)`、`isJson(value)`、`isKey(value)`、`isObject(value)`、`kebab(name)`
