# Web v1 Compatibility Matrix

The host explicitly selects `'mdx'` or `'mdc'`. This project supports a **declarative block-level subset** of both formats. The parser reads registered contracts without compiling documents, executing JavaScript, or loading UI libraries. Both formats produce the same semantic tree structure. Source positions are stored separately, with offsets measured in UTF-16 code units of the raw string as half-open ranges `[start, end)`.

[Getting Started](getting-started.md) · [Dual-Format Inputs & Expected Trees](examples/README.md) · [Recovery Inputs](../examples/recovery.json) · [Streaming & Fault Tolerance Guide](streaming.md)

## Input Conventions

Component tags start at the beginning of a line. MDX opening tags may break lines after the component name, between attributes, and before `>` or `/>`, with indentation allowed on attribute continuation lines. Placing child content and closing markers on their own lines is recommended. Component names, fields, and available actions are governed by the host registry. Individual attribute snippets below assume the corresponding contract declares that type.

| Case | MDX | MDC | Result |
| --- | --- | --- | --- |
| Prose | `## Itinerary`, `**West Lake**`, `~~old~~`, `![photo](url)`, GFM tables & task lists | Same | Headings, paragraphs, lists, task lists, tables, images, blockquotes, emphasis, strikethrough, thematic breaks, line breaks, links, inline and fenced code |
| Frontmatter | `---\ntitle: ...\n---` at file start | Same | Parsed into `tree.frontmatter`; silently waits for closure while streaming |
| Math | `$\xi$`, standalone `$$x^2$$`, multi-line formulas wrapped by `$$` on preceding/following lines | Same | `inlineMath` and `math`; preserves TeX verbatim and does not transform inside code |
| Standalone component | `<Slider />` | `::slider` followed by `::` on a new line | Registered `Slider` |
| Nesting | `<Slider />` inside `<Card>`, closed with `</Card>` | Standard `@nuxtjs/mdc` outer-more-colons (`:::card` wrapping `::slider`), also compatible with inner-incrementing colons | Preserves default child content in source order |
| String | `place="Hangzhou"` | `place="Hangzhou"` | Preserves string (`min="0"` also remains a string) |
| Number, Boolean | `min={0}`, `wrap={false}` | `:min="0"`, `:wrap="false"` | Number `0`, boolean `false` |
| Composite value | `args={{"place":"West Lake"}}` | `:args='{"place":"West Lake"}'` | Objects and arrays recursively validated against contract; only nullable fields accept `null` |
| Shared state | `bind="zoom"` | Same | Read/write restricted to components declaring a model, constrained by range and step |
| Instance action | `action="travel-map.flyTo"` | Same | `args` validated against target action; fires on click once target is ready and authorized |
| Invalid expression | `min={1+1}` | `:min="1+1"` | Records a diagnostic without executing; optional fields with defaults fall back per rules |
| Field conflict | `min={0} min={1}` | `min="0" :min="1"` | Reports a conflict at the normalized duplicate field |
| Pseudo-tags in code | `<Slider />` inside fenced code | `::slider` inside fenced code | Rendered as code only; no instance allocated |
| Missing close | Missing `</Card>` | Missing closing `::` line | Remains pending during input; locally falls back after end and attempts recovery of subsequent standalone headings |

- MDX uses PascalCase component names. Registered standard layouts can also be written as lowercase aliases such as `<stack>` or `<grid>`, with matching opening and closing tags (when exported to standard MDX, they are normalized to PascalCase with block blank lines and prose escaping automatically added). MDC uses kebab-case names, supporting both standard `@nuxtjs/mdc` outer-more-colons nesting (`::::stack` -> `:::row` -> `::box`) and streaming inner-incrementing syntax, while normalizing to standard outer-more-colons format on export. Fields match by canonical or kebab-case name. `id`, `bind`, `action`, and `args` are handled by the runtime.
- `content` values are `none`, `inline`, or `blocks`. Buttons use single-paragraph inline content; embedded links and controls will not mount inside buttons. Cards and layout containers can contain block children. [Layout props](components.md#5-built-in-layouts-layouts) have explicit value ranges.
- Raw HTML is treated as static content and is never injected via `innerHTML`. Only static `<img src alt title width height />` tags matching the safe allowlist are normalized into `image` nodes alongside Markdown `![alt](url)` (tags containing `on*`, `style`, or unknown attributes fall back to plain text). Links and images allow HTTP(S) and relative URLs by default, rejecting protocol-relative URLs and unsupported protocols. The host can disable images via the `images` option, provide a custom URL resolver, or use the `markdown` route map (`hr`/`img`/`table`/`a`/`blockquote`/`code`) to route native Markdown elements directly to bound UI components (with hot-swapping and automatic fallback). Unmapped Markdown nodes preserve their original text.
- Arbitrary JSX, module imports, namespaces, spread attributes, functions, variable evaluation, MDC component YAML, named slots, and inline component extensions are unsupported. Documents require no scripting. `generatePrompt` exports currently available [fields and types](actions-services.md#4-exporting-component-contracts-llm-streaming-integration).

## Parse & Streaming Limits

`@intelligent-md/parser`'s `parse({ source, format, catalog, final, limits })` accepts a plain `catalog` contract array (such as `runtime.contracts`) and returns `tree`, `ranges`, `pending`, and `diagnostics`. Pass the same optional `limits` to `runtime.open` for streaming sessions. Each limit must be a positive safe integer.

| Field | Default | Behavior When Reached |
| --- | ---: | --- |
| `maxInputLength` | 1,048,576 | Prefix is parsed as unterminated input; excess remains static text and reports `INPUT_LIMIT` |
| `maxDepth` | 100 | Allows up to 100 component nesting levels; deeper components locally fall back and report `INVALID_NESTING` |
| `maxAttributeLength` | 65,536 | Reports `ATTRIBUTE_LIMIT` when a single component's attribute segment is too long |
| `maxPendingLength` | 65,536 | Excessively long pending segments temporarily display as raw text and report `PENDING_LIMIT`, eligible for later re-parsing |

All lengths are measured in UTF-16 code units. Raw text beyond the parsed prefix is still retained and displayed by the session. Hosts should also enforce network byte and cumulative input budgets according to their own resource limits. The streaming API only accepts appended text and provides no instance-preservation guarantees for arbitrary-position edits.

## Fault Tolerance & Degradation

- `Stack`, `Row`, `Grid`, `Box`, and components registered via `createIntelligentMD` that do not declare `services`, `actions`, or `requires` **enable `preview: true` by default** (can be explicitly disabled with `preview: false`). Block and inline containers display received children immediately after passing opening tag validation; `pending` only records the opening marker for such containers, preserving views and local state on close, and recovering `UNCLOSED_COMPONENT` with `keep` if the stream is truncated.
- Components in MDX and MDC that do not declare external `services`, `actions`, or `requires` can further enable `preview: 'partial'` (or `{ partial: true, atomic?: string[], require?: string[] }`) for full-field progressive preview inside an unclosed opening tag: without waiting for all required props or a specific attribute order, it safely parses closed props, `bind`, and unclosed string/array/object prefixes, forwarding the `streaming` state before tag closure (without prematurely writing shared state or falsely reporting `INVALID_BINDING`). When `require` is specified, `placeholders`/`skeleton` is used until the minimum ready props arrive, mounting the real component once satisfied. Legacy item-by-item `preview: { items: 'steps' }` is also supported.
- Components with `services`, `actions`, `requires`, or unclosed self tags do not mount real instances or invoke services until boundaries are confirmed. The parser preserves exact insertion positions and safe display props in `Snapshot.placeholders`, allowing the host to render in-place skeleton placeholders via the registration's `skeleton` option or `<IntelligentMarkdown :skeleton="true" />`.
- Inside unclosed built-in layouts or containers with `preview` enabled, local controls that are themselves completely closed and declare no external services/actions can mount early in source order with stable identity; components with `services`, `actions`, or `requires` still wait for all ancestors to close. Containers without preview enabled still wait for complete boundaries. Unknown components extract readable static content. Invalid layout display props fall back to defaults whenever possible while preserving child content.
- `parse` and `runtime.open` accept an explicit `recoverDisplayProps: true` flag to repair common MDC type marker and inline math escaping errors strictly for display-only components. Disabled by default. Repaired props still undergo type and range validation while preserving original offsets and emitting `RECOVERED_PROP` warnings. `id`, `bind`, `action`, and `args` are excluded from recovery. See [display prop recovery](streaming.md#4-display-prop-recovery-recoverdisplayprops).
- Inline math does not span lines and has no inner whitespace adjacent to delimiters. Escape literal dollar signs with `\$`. Unclosed block math missing a closing line retains raw text after input ends and reports `UNCLOSED_MATH`. Renderer loading failures or invalid TeX affect only that formula. See [math formula integration](getting-started.md#6-math-formula-styling).
- Duplicate IDs do not overwrite already confirmed instances. Missing targets, invalid action arguments, or missing dependencies disable the corresponding action while button text, adjacent controls, and subsequent headings remain visible.
- When a map is registered with `component: null`, the location summary is still preserved. When only the geocoding service is missing, manual zooming and `fitBounds` remain functional. Failed geolocation leaves the current viewport unchanged, and retrying only re-dispatches that query.
- When a single custom component fails to render, it degrades locally. Subscriptions, diagnostics, and cleanup callbacks remain isolated. Errors are exposed via `onDiagnostic` and snapshots; see [error isolation and diagnostics](streaming.md#5-error-isolation-retry-diagnostics).
