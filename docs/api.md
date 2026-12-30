# API 参考

[快速上手](getting-started.md) · [UI 预设](presets.md) · [组件与 UI 库](components.md) · [布局与方言](markdown.md) · [流式与容错](streaming.md) · [函数图](function-plot.md) · [地图](map.md)

---

## `@intelligent-md/runtime`

### `createIntelligentMD(options?) => Runtime`

创建文档运行时实例（可跨多个会话复用）。

```ts
type CreateOptions = {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes                                           // 将原生 Markdown 元素（共 15 项）路由到已绑定组件或直接组件
  ui?: PresetUI                                                       // 共享给套件与自定义 View 的私有 UI 控件映射
  layouts?: boolean                                                   // 默认 true
  images?: ImagePolicy                                                // 默认 true；支持 false 或 (url, info) => string | boolean | null | undefined
  dialects?: DialectsConfig                                           // 可选 Markdown 方言开关（默认仅 codeMeta 为 true）
  bindingFallback?: BindingFallback                                   // 共享 bind 数值约束回退策略：'snap'（默认）| 'keep' | 'strict'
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
| `ui` | `readonly PresetUI \| undefined` | 合并预设与顶层配置后的只读共享 UI 映射 |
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
  dialects?: DialectsConfig     // 默认继承 runtime.dialects（通过 mergeDialects() 按会话覆写）
  bindingFallback?: BindingFallback // 默认继承 runtime.bindingFallback（默认 'snap'）
}
```

| `Session` 方法 / 属性 | 签名 | 说明 |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | 会话关联的契约集合 |
| `ui` | `readonly PresetUI \| undefined` | 从运行时继承的只读 UI 控件映射 |
| `append(chunk)` | `(chunk: string) => void \| 'SESSION_FINISHED' \| 'SESSION_DISPOSED'` | 追加解码后的新增文本片段（微任务合批提交） |
| `flush()` | `() => void` | 立即同步解析并提交当前已追加缓冲 |
| `finish()` | `() => void` | 宣告输入结束并执行终态恢复，已挂载组件继续交互 |
| `getSnapshot()` | `() => Snapshot` | 获取当前只读冻结快照 |
| `export(options?)` | `(options?: SessionExportOptions) => string` | 从当前快照与实时状态导出标准 `.mdx` / `.mdc`（支持 `'static'` 状态固化与跨格式导出） |
| `subscribe(listener)` | `(listener: (next: Snapshot) => void) => () => void` | 订阅后续快照变更，返回取消订阅函数 |
| `setState(key, value)` | `(key: string, value: Json) => void` | 从宿主写入共享状态（自动执行全部绑定控件的约束校验） |
| `instances()` | `() => ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>` | 查询当前活跃组件实例 |
| `binding(name)` | `(name: string) => Binding` | 按规范组件名获取当前绑定项 |
| `markdown(element)` | `(element: MarkdownElement) => ResolvedMarkdownRoute \| undefined` | 解析指定原生 Markdown 元素的当前路由结果 |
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

### Presets（`definePreset`、`scopePreset`、`resolvePresets`）

```ts
type Preset<Components extends ComponentRegistry = ComponentRegistry> = {
  name: string
  presets?: readonly PresetInput[]
  components?: Components
  markdown?: MarkdownRoutes
  ui?: PresetUI
  services?: Services
  layouts?: boolean
  dialects?: DialectsConfig
}

type PresetScopeOptions<Name extends string = string> = {
  prefix?: string
  include?: readonly Name[]
  exclude?: readonly Name[]
}
```

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `definePreset` | `<Options = void, P extends Preset = Preset>(factory: (options?: Options) => P) => PresetFactory<Options, P>` | 定义可复用的参数化预设工厂（详情见 [UI 预设](presets.md)） |
| `scopePreset` | `<Name extends string, Components>(preset: Preset<Components>, options?: PresetScopeOptions<Name>) => Preset<Components>` | 为预设中的组件名添加前缀或按 `include` / `exclude` 过滤，并同步改写其 `markdown` 引用 |
| `resolvePresets` | `(presets?: readonly PresetInput[], overrides?) => ResolvedPresetOptions` | 递归拍平并按声明顺序合并预设与顶层覆写 |

### Markdown 路由（`MarkdownElement`、`MarkdownRoutes`、`MarkdownElementSpec`）

支持将全部 **15** 个原生 Markdown 元素映射到已绑定组件或直接组件：

```ts
type MarkdownElement =
  | 'hr' | 'img' | 'table' | 'thead' | 'tbody' | 'tr' | 'th' | 'td'
  | 'a' | 'blockquote' | 'callout' | 'kbd' | 'mark' | 'code' | 'checkbox'

type MarkdownElementSpec = {
  component: unknown
  props?: Record<string, string>
  encode?: Record<string, (value: unknown) => unknown>
  mapProps?: (data: Record<string, unknown>) => Record<string, unknown>
}

type MarkdownRoutes = Partial<Record<
  MarkdownElement,
  false | string | object | ((props: Record<string, unknown>) => unknown) | MarkdownElementSpec
>>
```

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `extractTableData` | `(node: TableNode) => MarkdownTableData` | 从表格节点提取 `headers`、`rows`、`records` 与 `align` |
| `resolveMarkdownRoute` | `(element: MarkdownElement, routes: MarkdownRoutes \| undefined, lookup) => ResolvedMarkdownRoute \| undefined` | 解析目标路由（含 `Divider`、`Image`、`Table` 自动路由与 `false` 禁用） |
| `projectMarkdownProps` | `(resolved: ResolvedMarkdownRoute, element: MarkdownElement, data: Record<string, unknown>) => ProjectedMarkdownRender` | 将元素数据投影并编码为目标组件的最终 `props` |

### 内置布局（`layouts`、`LayoutName`）

| 导出 | 类型 / 值 | 说明 |
| --- | --- | --- |
| `LayoutName` | `'Stack' \| 'Row' \| 'Grid' \| 'Box' \| 'Spacer' \| 'Divider'` | 6 个内置纯展示布局组件名联合类型 |
| `layouts` | `Record<LayoutName, Pick<ComponentContract, 'content' \| 'props'>>` | 6 个内置布局的标准逻辑契约定义（详见 [布局与方言](markdown.md)） |

### 博客存储（`createBlogStore`、`extractBlogAttrs`）

面向静态 MDX / MDC 博客页面的无框架状态与动作存储（详见 [博客站无缝移植](blog-portability.md)）：

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `createBlogStore` | `(options?: BlogStoreOptions) => BlogStore` | 创建支持 `presets`、`components`、`markdown`、`ui`、`layouts`、`bindingFallback`、`initialState` 与服务的静态博客 store |
| `extractBlogAttrs` | `(raw: Record<string, unknown>, contract: ComponentContract) => ExtractedBlogAttrs` | 从宿主组件 props 归一化 `id`/`bind`/`action`/`args`、`:prop` 字面量、kebab-case 别名与默认值 |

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
type RenderImage = (info: { url: string; alt: string; title?: string; width?: number; height?: number }) => ReactNode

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

### `@intelligent-md/react/blog`

- `createMDXBlog(options?: MDXBlogOptions) => { Provider, components, useBlogStore, useBlogState }`：返回 `<Provider initialState? documentId?>`、可直接传给 `<MDXProvider>` / `MDXRemote` 的 `components` 映射（含布局与 `markdown` 路由映射）以及读取共享状态的 Hooks。
- `blogLayouts`：`Readonly<Record<LayoutName, ComponentType<BlogComponentProps>>>`，同时具名导出 `Stack`、`Row`、`Grid`、`Box`、`Spacer`、`Divider`。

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
- `#image="{ url, alt, title, width, height }"`：自定义 Markdown 图片 `![alt](url)` 与静态 `<img>` 的渲染（如接入图片灯箱、懒加载或框架 Image 组件）。

### 导出函数与组件

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `IntelligentMarkdown` | Vue `Component` | 消费 `Session` 并渲染文档树 |
| `useInstanceContext()` | `() => InstanceContext` | 获取当前组件实例上下文 |
| `useStreaming()` | `() => ComputedRef<boolean>` | 当前组件是否正处于流式属性预览阶段 |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, Component>>` | 在自定义 View 中获取宿主控件、私有 `ui` 与内置布局 |
| `MathFormula` | Vue `Component`（props：`tex: string`, `display?: boolean`） | KaTeX 数学公式组件 |
| `mathText(text)` | `(text: string) => VNodeChild` | 将普通字符串中的 `$...$` 片段转为 `MathFormula` VNode |

### `@intelligent-md/vue/blog`

- `createMDCBlog(options?: MDCBlogOptions) => { Provider, components, plugin }`：返回 `<Provider initialState? documentId?>`、同时包含 PascalCase 与 kebab-case 及 `markdown` 路由组件的 `components` 映射，以及可传给 `app.use(plugin)` 的 Vue 插件。
- `blogLayouts`：`Readonly<Record<LayoutName, Component>>`，同时具名导出 `Stack`、`Row`、`Grid`、`Box`、`Spacer`、`Divider`。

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
  recoverDisplayProps: false,
  images: true,
  dialects: { githubAlerts: true, kbd: true, mark: true }
})
// result: { tree, ranges, pending, placeholders, diagnostics }

const mdc = serialize(result.tree, { format: 'mdc', mode: 'static', catalog: runtime.contracts })
const converted = convert({
  source,
  from: 'mdx',
  to: 'mdc',
  catalog: runtime.contracts,
  recoverDisplayProps: true,
  images: true,
  dialects: { githubAlerts: true }
})
```

---

## `@intelligent-md/compiler` 与 `@intelligent-md/compiler/vite`

编译期组件契约自动提取工具与 Vite 插件，根据 Vue / React 组件源码与 `.d.ts` 类型声明自动生成并注入纯 JSON `contract`。完整提取规则、JSDoc 标注与诊断说明见 [编译器指南](compiler.md)。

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

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `createContractExtractor(options?)` | `(options?: CompilerOptions) => ContractExtractor` | 创建可复用增量提取器（`transform`、`extractComponent`、`invalidate`、`dispose`） |
| `transformSource(filePath, code, options?)` | `(filePath: string, code: string, options?: CompilerOptions) => TransformResult` | 一次性扫描并改写模块源码中的 `createIntelligentMD` / `replaceComponents` |
| `extractComponentContract(filePath, exportName?, options?)` | `(filePath: string, exportName?: string, options?: CompilerOptions & { name?: string }) => ExtractComponentResult` | 提取指定组件导出的逻辑契约与诊断列表 |
| `formatDiagnostic(diagnostic)` | `(d: ExtractDiagnostic) => string` | 将 `ExtractDiagnostic` 格式化为可读控制台提示文本 |

---

## `@intelligent-md/core`

无框架、无 DOM 的纯类型与校验原语：
- 文档与节点类型：`Json`、`RangeInSource`、`ComponentNode`、`ImageNode`、`TableAlign`、`TableCellNode`、`TableRowNode`、`TableNode`、`CalloutKind`、`CalloutDialect`、`CalloutNode`、`DocNode`、`DocumentTree`、`PendingPlaceholder`、`Diagnostic`、`DiagnosticEvent`
- 契约与方言类型：`Shape`、`PreviewConfig`、`ComponentContract`、`DialectOptions`、`DialectsConfig`、`ResolvedDialects`
- 函数与类：`ContractError`、`createCatalog(contracts)`、`resolveDialects(config?)`、`mergeDialects(base?, override?)`、`assertShape(shape, path)`、`matches(shape, value)`、`parseLiteral(raw)`、`isJson(value)`、`isKey(value)`、`isObject(value)`、`kebab(name)`
