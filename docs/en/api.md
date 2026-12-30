# API Reference

[Getting Started](getting-started.md) · [Components & UI Libraries](components.md) · [Streaming & Fault Tolerance](streaming.md) · [Actions, Services & LLM Integration](actions-services.md) · [Official Kits](kits.md)

---

## `@intelligent-md/runtime`

### `createIntelligentMD(options?) => Runtime`

Creates a document runtime instance (reusable across multiple sessions).

```ts
type CreateOptions = {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes                                           // Route native hr/img/table/a/blockquote/callout/kbd/mark/code to bound components
  layouts?: boolean                                                   // Default: true
  images?: ImagePolicy                                                // Default: true; supports false or (url, info) => string | boolean | null | undefined
  dialects?: DialectsConfig                                           // Opt-in Markdown dialects (boolean or per-dialect toggles: githubAlerts/obsidianCallouts/containers/mkdocs/boldCallouts/kbd/mark/codeMeta)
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
  dialects?: DialectsConfig     // Inherits runtime.dialects by default (can be overridden per session)
}
```

| `Session` Method / Property | Signature | Description |
| --- | --- | --- |
| `contracts` | `readonly ComponentContract[]` | Component contracts associated with this session |
| `append(chunk)` | `(chunk: string) => void \| 'SESSION_FINISHED' \| 'SESSION_DISPOSED'` | Appends a newly decoded text chunk (committed in microtask batches) |
| `flush()` | `() => void` | Synchronously parses and commits the currently buffered input immediately |
| `finish()` | `() => void` | Signals end of input and runs final recovery; mounted components remain interactive |
| `getSnapshot()` | `() => Snapshot` | Returns the current read-only frozen snapshot |
| `export(options?)` | `(options?: SessionExportOptions) => string` | Exports standard `.mdx` / `.mdc` from the current snapshot and live state (supports `'static'` state freezing and cross-format export) |
| `subscribe(listener)` | `(listener: (next: Snapshot) => void) => () => void` | Subscribes to subsequent snapshot updates; returns an unsubscribe function |
| `setState(key, value)` | `(key: string, value: Json) => void` | Writes shared state from the host (automatically validates constraints across all bound controls) |
| `instances()` | `() => ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>` | Queries currently active component instances |
| `binding(name)` | `(name: string) => Binding` | Retrieves the current binding entry by canonical component name |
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

### Exported Functions & Components

| Export | Signature | Description |
| --- | --- | --- |
| `IntelligentMarkdown` | `ComponentType<IntelligentMarkdownProps>` | Consumes a `Session` and renders the document tree |
| `useInstanceContext()` | `() => InstanceContext` | Returns the current component instance context (must be called inside a mounted control) |
| `useStreaming()` | `() => boolean` | Whether the current component is in the streaming prop preview phase |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, ComponentType<LocalComponentProps>>>` | Retrieves host controls, private `ui` overrides, and built-in layouts inside a custom View |
| `MathFormula` | `({ tex, display? }) => JSX.Element` | KaTeX math formula component |
| `mathText(text)` | `(text: string) => ReactNode` | Converts `$...$` segments in a plain string into `MathFormula` nodes |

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
- `#image="{ url, alt, title }"`: Customizes rendering of Markdown images `![alt](url)` (e.g., integrating a lightbox, lazy loading, or a framework Image component).

### Exported Functions & Components

| Export | Signature | Description |
| --- | --- | --- |
| `IntelligentMarkdown` | Vue `Component` | Consumes a `Session` and renders the document tree |
| `useInstanceContext()` | `() => InstanceContext` | Returns the current component instance context |
| `useStreaming()` | `() => ComputedRef<boolean>` | Whether the current component is in the streaming prop preview phase |
| `useComponents(overrides?)` | `(overrides?: UILibrary) => Readonly<Record<string, Component>>` | Retrieves host controls, private `ui` overrides, and built-in layouts inside a custom View |
| `MathFormula` | Vue `Component` (props: `tex: string`, `display?: boolean`) | KaTeX math formula component |
| `mathText(text)` | `(text: string) => VNodeChild` | Converts `$...$` segments in a plain string into `MathFormula` VNodes |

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
  recoverDisplayProps: false
})
// result: { tree, ranges, pending, placeholders, diagnostics }

const mdc = serialize(result.tree, { format: 'mdc', mode: 'static', catalog: runtime.contracts })
const converted = convert({ source, from: 'mdx', to: 'mdc', catalog: runtime.contracts, recoverDisplayProps: true })
```

---

## `@intelligent-md/compiler` & `@intelligent-md/compiler/vite`

Compile-time component contract auto-extraction tools and Vite plugin. Generates and injects pure JSON `contract` definitions from Vue SFC / Vue `defineComponent` / React TSX and `.d.ts` type declarations, emitting diagnostics when extraction is unavailable.

### Vite Plugin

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

### Programmatic API (`@intelligent-md/compiler`)

| Export | Signature | Description |
| --- | --- | --- |
| `createContractExtractor(options?)` | `(options?: CompilerOptions) => ContractExtractor` | Creates a reusable incremental extractor (providing `transform`, `extractComponent`, `invalidate`, and `dispose`) |
| `transformSource(filePath, code, options?)` | `(filePath: string, code: string, options?: CompilerOptions) => TransformResult` | Scans and rewrites `createIntelligentMD` / `replaceComponents` calls in a single module source in one pass |
| `extractComponentContract(filePath, exportName?, options?)` | `(filePath: string, exportName?: string, options?: CompilerOptions & { name?: string }) => ExtractComponentResult` | Extracts the logical contract and diagnostic list for a specified component export |
| `formatDiagnostic(diagnostic)` | `(d: ExtractDiagnostic) => string` | Formats an `ExtractDiagnostic` into a human-readable console message |

Common diagnostic codes: `CONTRACT_UNAVAILABLE`, `SPREAD_UNAVAILABLE`, `DYNAMIC_KEY_UNAVAILABLE`, `SFC_UNAVAILABLE`, `COMPILER_UNAVAILABLE`, `UNSUPPORTED_PROP_TYPE`, `RESERVED_PROP_SKIPPED`, `DUPLICATE_PROP_ALIAS`, `SLOTS_INDETERMINATE`, `NAMED_SLOTS_IGNORED`, `EVENT_NOT_SERIALIZABLE`, `CONVERTER_UNTYPED`, `INVALID_ANNOTATION`.

---

## `@intelligent-md/core`

Framework-agnostic, DOM-free pure types and validation primitives:
- Types: `Json`, `RangeInSource`, `ComponentNode`, `DocNode`, `DocumentTree`, `PendingPlaceholder`, `Diagnostic`, `DiagnosticEvent`, `Shape`, `PreviewConfig`, `ComponentContract`
- Functions & Classes: `ContractError`, `createCatalog(contracts)`, `assertShape(shape, path)`, `matches(shape, value)`, `isJson(value)`, `isKey(value)`, `isObject(value)`, `kebab(name)`
