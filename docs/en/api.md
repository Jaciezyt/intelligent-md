# API Reference

[Getting Started](getting-started.md) · [UI Presets](presets.md) · [Components & UI Libraries](components.md) · [Layouts & Dialects](markdown.md) · [Streaming & Fault Tolerance](streaming.md) · [Function Plot](function-plot.md) · [Map Kit](map.md)

---

## `@intelligent-md/runtime`

### `createIntelligentMD(options?) => Runtime`

Creates a document runtime instance (reusable across multiple sessions).

```ts
type CreateOptions = {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes                                           // Route native Markdown elements (all 15) to bound or direct components
  ui?: PresetUI                                                       // Private UI map shared with kits and custom Views
  layouts?: boolean                                                   // Default: true
  images?: ImagePolicy                                                // Default: true; supports false or (url, info) => string | boolean | null | undefined
  dialects?: DialectsConfig                                           // Opt-in Markdown dialects (only codeMeta defaults to true)
  bindingFallback?: BindingFallback                                   // Numeric binding constraint fallback: 'snap' (default) | 'keep' | 'strict'
  services?: Services
  authorize?: (service: string, component: string, documentId: string) => boolean
  timeoutMs?: number                                                  // Default: 10000
  maxActive?: number                                                  // Default: 32
  onDiagnostic?: (event: DiagnosticEvent) => void
}
```

### `Runtime`

| Method / Property | Signature | Description |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | Read-only array of normalized contracts from the current registry |
| `ui` | `readonly PresetUI \| undefined` | Read-only merged shared UI map from presets and top-level options |
| `open(options)` | `(options: OpenOptions) => Session` | Opens an isolated streaming document session |
| `generatePrompt(options)` | `({ format, documentId?, mode?, frontmatter? }) => string` | Exports compact contract JSON for LLMs under current permissions (supports `'interactive'` / `'static'` and frontmatter hints) |
| `exportDocument(options)` | `(options: ExportDocumentOptions) => ConvertResult` | Parses, optionally repairs, and serializes into standard `.mdx` / `.mdc` (supports cross-format conversion, static freezing, imports, and component remapping) |
| `replaceComponents(next)` | `(next: ComponentRegistry) => void` | Atomically hot-swaps component implementations (logical contracts must remain consistent) |
| `refreshPermissions()` | `() => void` | Recomputes service authorizations, aborts revoked in-flight requests, and refreshes all active sessions |
| `activeRequests()` | `() => number` | Returns the current number of in-flight external service requests |

### `OpenOptions` & `Session`

```ts
type OpenOptions = {
  documentId: string
  format: 'mdx' | 'mdc'
  initialState?: Record<string, Json>
  limits?: ParseLimits
  recoverDisplayProps?: boolean // Default: false
  images?: ImagePolicy          // Inherits runtime.images by default (default: true)
  dialects?: DialectsConfig     // Inherits runtime.dialects; merged per session via mergeDialects()
  bindingFallback?: BindingFallback // Inherits runtime.bindingFallback (default: 'snap')
}
```

| `Session` Method / Property | Signature | Description |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | Component contracts associated with this session |
| `ui` | `readonly PresetUI \| undefined` | Read-only UI map inherited from the runtime |
| `append(chunk)` | `(chunk: string) => void \| 'SESSION_FINISHED' \| 'SESSION_DISPOSED'` | Appends a newly decoded text chunk (committed in microtask batches) |
| `flush()` | `() => void` | Synchronously parses and commits the currently buffered input immediately |
| `finish()` | `() => void` | Signals end of input and runs final recovery; mounted components remain interactive |
| `getSnapshot()` | `() => Snapshot` | Returns the current read-only frozen snapshot |
| `export(options?)` | `(options?: SessionExportOptions) => string` | Exports standard `.mdx` / `.mdc` from the current snapshot and live state (supports `'static'` state freezing and cross-format export) |
| `subscribe(listener)` | `(listener: (next: Snapshot) => void) => () => void` | Subscribes to subsequent snapshot updates; returns an unsubscribe function |
| `setState(key, value)` | `(key: string, value: Json) => void` | Writes shared state from the host (automatically validates constraints across all bound controls) |
| `instances()` | `() => ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>` | Queries currently active component instances |
| `binding(name)` | `(name: string) => Binding` | Retrieves the current binding entry by canonical component name |
| `markdown(element)` | `(element: MarkdownElement) => ResolvedMarkdownRoute \| undefined` | Resolves the active route for a native Markdown element |
| `connect(key, version)` | `(key: string, version: number) => InstanceContext` | Connects an instance lifecycle from a renderer or headless host |
| `dispose()` | `() => void` | Disposes the session, aborts all in-flight services, and releases all instances |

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

### Presets (`definePreset`, `scopePreset`, `resolvePresets`)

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

| Export | Signature | Description |
| --- | --- | --- |
| `definePreset` | `<Options = void, P extends Preset = Preset>(factory: (options?: Options) => P) => PresetFactory<Options, P>` | Defines a reusable, parameterized preset factory (see [UI Presets](presets.md)) |
| `scopePreset` | `<Name extends string, Components>(preset: Preset<Components>, options?: PresetScopeOptions<Name>) => Preset<Components>` | Prefixes or filters (`include` / `exclude`) components in a preset and rewrites its `markdown` references |
| `resolvePresets` | `(presets?: readonly PresetInput[], overrides?) => ResolvedPresetOptions` | Recursively flattens and merges presets with top-level overrides in declaration order |

### Markdown Routing (`MarkdownElement`, `MarkdownRoutes`, `MarkdownElementSpec`)

Routes all **15** native Markdown elements to bound or direct components:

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

| Export | Signature | Description |
| --- | --- | --- |
| `extractTableData` | `(node: TableNode) => MarkdownTableData` | Extracts `headers`, `rows`, `records`, and `align` from a table node |
| `resolveMarkdownRoute` | `(element: MarkdownElement, routes: MarkdownRoutes \| undefined, lookup) => ResolvedMarkdownRoute \| undefined` | Resolves an element route (including automatic `Divider`/`Image`/`Table` routing and `false` opt-out) |
| `projectMarkdownProps` | `(resolved: ResolvedMarkdownRoute, element: MarkdownElement, data: Record<string, unknown>) => ProjectedMarkdownRender` | Projects and encodes element data into target component `props` |

### Built-in Layouts (`layouts`, `LayoutName`)

| Export | Type / Value | Description |
| --- | --- | --- |
| `LayoutName` | `'Stack' \| 'Row' \| 'Grid' \| 'Box' \| 'Spacer' \| 'Divider'` | Union of the 6 built-in presentation-only layout component names |
| `layouts` | `Record<LayoutName, Pick<ComponentContract, 'content' \| 'props'>>` | Standard logical contracts for the 6 built-in layouts (see [Layouts & Dialects](markdown.md)) |

### Blog Store (`createBlogStore`, `extractBlogAttrs`)

Framework-agnostic state and action store for static MDX / MDC blog pages (see [Seamless Blog Portability](blog-portability.md)):

| Export | Signature | Description |
| --- | --- | --- |
| `createBlogStore` | `(options?: BlogStoreOptions) => BlogStore` | Creates a static blog store supporting `presets`, `components`, `markdown`, `ui`, `layouts`, `bindingFallback`, `initialState`, and services |
| `extractBlogAttrs` | `(raw: Record<string, unknown>, contract: ComponentContract) => ExtractedBlogAttrs` | Normalizes `id`/`bind`/`action`/`args`, `:prop` literals, kebab-case aliases, and defaults from host component props |

---

## `@intelligent-md/react`

Subpath exports:
- `@intelligent-md/react`: Components, hooks, and types
- `@intelligent-md/react/blog`: Standard MDX blog adapter (`createMDXBlog`, `Stack`/`Row`/`Grid`/`Box`/`Spacer`/`Divider`, `blogLayouts`)
- `@intelligent-md/react/math.css`: Local KaTeX stylesheet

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

### Exported Functions & Components

| Export | Signature | Description |
| --- | --- | --- |
| `IntelligentMarkdown` | `ComponentType<IntelligentMarkdownProps>` | Consumes a `Session` and renders the document tree |
| `useInstanceContext()` | `() => InstanceContext` | Returns the current component instance context (must be called inside a mounted control) |
| `useStreaming()` | `() => boolean` | Whether the current component is in the streaming prop preview phase |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, ComponentType<LocalComponentProps>>>` | Retrieves host controls, private `ui` overrides, and built-in layouts inside a custom View |
| `MathFormula` | `({ tex, display? }) => JSX.Element` | KaTeX math formula component |
| `mathText(text)` | `(text: string) => ReactNode` | Converts `$...$` segments in a plain string into `MathFormula` nodes |

### `@intelligent-md/react/blog`

- `createMDXBlog(options?: MDXBlogOptions) => { Provider, components, useBlogStore, useBlogState }`: Returns `<Provider initialState? documentId?>`, a `components` map ready for `<MDXProvider>` / `MDXRemote` (including layouts and `markdown` routes), and hooks to read shared blog state.
- `blogLayouts`: `Readonly<Record<LayoutName, ComponentType<BlogComponentProps>>>`, alongside named exports `Stack`, `Row`, `Grid`, `Box`, `Spacer`, and `Divider`.

---

## `@intelligent-md/vue`

Subpath exports:
- `@intelligent-md/vue`: Components, composables, and types
- `@intelligent-md/vue/blog`: Standard `@nuxtjs/mdc` / Nuxt Content blog adapter (`createMDCBlog`, `Stack`/`Row`/`Grid`/`Box`/`Spacer`/`Divider`, `blogLayouts`)
- `@intelligent-md/vue/math.css`: Local KaTeX stylesheet

### `<IntelligentMarkdown />`

Props:
- `session: Session` (required)
- `ui?: UILibrary`
- `markdown?: MarkdownRoutes`
- `messages?: RendererMessages`
- `skeleton?: SkeletonOption` (`boolean | Component`)

Slots:
- `#text="{ value }"`: Customizes rendering of prose text, inline code, and code blocks.
- `#math="{ tex, display, node }"`: Customizes the outer wrapper for inline and block math formula nodes (e.g., adding streaming entrance animations).
- `#image="{ url, alt, title, width, height }"`: Customizes rendering of Markdown images `![alt](url)` and static `<img>` elements (e.g., integrating a lightbox, lazy loading, or a framework Image component).

### Exported Functions & Components

| Export | Signature | Description |
| --- | --- | --- |
| `IntelligentMarkdown` | Vue `Component` | Consumes a `Session` and renders the document tree |
| `useInstanceContext()` | `() => InstanceContext` | Returns the current component instance context |
| `useStreaming()` | `() => ComputedRef<boolean>` | Whether the current component is in the streaming prop preview phase |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, Component>>` | Retrieves host controls, private `ui` overrides, and built-in layouts inside a custom View |
| `MathFormula` | Vue `Component` (props: `tex: string`, `display?: boolean`) | KaTeX math formula component |
| `mathText(text)` | `(text: string) => VNodeChild` | Converts `$...$` segments in a plain string into `MathFormula` VNodes |

### `@intelligent-md/vue/blog`

- `createMDCBlog(options?: MDCBlogOptions) => { Provider, components, plugin }`: Returns `<Provider initialState? documentId?>`, a `components` map containing PascalCase, kebab-case, and `markdown`-routed entries for `@nuxtjs/mdc` / Nuxt Content, and a Vue `plugin` for `app.use(plugin)`.
- `blogLayouts`: `Readonly<Record<LayoutName, Component>>`, alongside named exports `Stack`, `Row`, `Grid`, `Box`, `Spacer`, and `Divider`.

---

## `@intelligent-md/parser`

Suitable for standalone static parsing, syntax checking, or server-side preprocessing without the runtime:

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

## `@intelligent-md/compiler` & `@intelligent-md/compiler/vite`

Compile-time component contract auto-extraction tools and Vite plugin that generate and inject pure JSON `contract` definitions from Vue / React sources and `.d.ts` declarations. See [Compiler Guide](compiler.md) for extraction rules, JSDoc annotations, and diagnostics.

```ts
import { intelligentMDContracts } from '@intelligent-md/compiler/vite'

intelligentMDContracts({
  tsconfig?: string                              // Searches upward for tsconfig.json by default
  root?: string                                  // Defaults to Vite config.root
  onUnavailable?: 'warn' | 'error' | 'silent'    // Severity level when unavailable; default: 'warn'
  defaultContent?: 'none' | 'inline' | 'blocks'  // Fallback when slot content is indeterminate; default: 'none'
  includeDescription?: boolean                   // Whether to extract component JSDoc summary; default: true
  warnPartial?: boolean                          // Whether to warn about skipped props/named slots, etc.; default: true
  include?: readonly (string | RegExp)[]
  exclude?: readonly (string | RegExp)[]
  onDiagnostic?: (diagnostic: ExtractDiagnostic) => void
})
```

| Export | Signature | Description |
| --- | --- | --- |
| `createContractExtractor(options?)` | `(options?: CompilerOptions) => ContractExtractor` | Creates a reusable incremental extractor (`transform`, `extractComponent`, `invalidate`, `dispose`) |
| `transformSource(filePath, code, options?)` | `(filePath: string, code: string, options?: CompilerOptions) => TransformResult` | Scans and rewrites `createIntelligentMD` / `replaceComponents` calls in a module source |
| `extractComponentContract(filePath, exportName?, options?)` | `(filePath: string, exportName?: string, options?: CompilerOptions & { name?: string }) => ExtractComponentResult` | Extracts the logical contract and diagnostic list for a specified component export |
| `formatDiagnostic(diagnostic)` | `(d: ExtractDiagnostic) => string` | Formats an `ExtractDiagnostic` into a human-readable console message |

---

## `@intelligent-md/core`

Framework-agnostic, DOM-free pure types and validation primitives:
- Document & node types: `Json`, `RangeInSource`, `ComponentNode`, `ImageNode`, `TableAlign`, `TableCellNode`, `TableRowNode`, `TableNode`, `CalloutKind`, `CalloutDialect`, `CalloutNode`, `DocNode`, `DocumentTree`, `PendingPlaceholder`, `Diagnostic`, `DiagnosticEvent`
- Contract & dialect types: `Shape`, `PreviewConfig`, `ComponentContract`, `DialectOptions`, `DialectsConfig`, `ResolvedDialects`
- Functions & classes: `ContractError`, `createCatalog(contracts)`, `resolveDialects(config?)`, `mergeDialects(base?, override?)`, `assertShape(shape, path)`, `matches(shape, value)`, `parseLiteral(raw)`, `isJson(value)`, `isKey(value)`, `isObject(value)`, `kebab(name)`
