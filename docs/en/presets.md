# UI Presets Guide (Presets)

[Getting Started](getting-started.md) · [Components & UI Libraries](components.md) · [Layouts & Markdown](markdown.md) · [Seamless Blog Portability](blog-portability.md) · [Function Plot Kit](function-plot.md) · [Map Kit](map.md) · [API Reference](api.md)

`intelligent-md` provides a composable preset system similar to UnoCSS's `presets: [presetWind4()]`. With a single line of configuration, you can wire up an entire UI component library—including contracts, event mappings, streaming skeletons, native Markdown routing, and private `ui` controls for kits—and override any part on demand with subsequent presets or top-level options.

---

## 1. How It Works (`definePreset` and `presets`)

`createIntelligentMD`, `createMDXBlog`, `createMDCBlog`, and `createBlogStore` all accept a `presets` array natively:

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      table: 'el-table'
    })
  ],
  // Top-level config always takes precedence, allowing custom domain components or overriding any built-in component
  components: {
    OrderCard: MyOrderCard
  }
})
```

### Merging Rules
- The `presets` array supports conditional entries (`false` / `null` / `undefined` are ignored automatically) and nested sub-presets (`preset.presets`).
- Entries merge left-to-right, and top-level `components`, `markdown`, `ui`, `services`, `layouts`, and `dialects` always take precedence.
- Presets can declare default Markdown dialect extensions via `dialects?: DialectsConfig`, merged sequentially with runtime and session `dialects` (see [Layouts & Markdown](markdown.md#2-markdown-dialects-switch-dialects)).
- Private `ui` controls provided by presets (consumed by `@intelligent-md/function-plot` / `@intelligent-md/map` via `useComponents()`, never exposed to the model contract) are automatically forwarded to `session.ui` and blog `store.ui`, and can still be overridden locally via `<IntelligentMarkdown ui={...} />`.

### `Preset` Type & Custom Presets

```ts
import { definePreset, scopePreset, type Preset } from '@intelligent-md/runtime'

// Preset fields: name, presets?, components?, markdown?, ui?, services?, layouts?, dialects?
export const presetMyCompany = definePreset<{ prefix?: string }>((options = {}): Preset =>
  scopePreset({
    name: 'my-company',
    components: { /* ... */ },
    markdown: { hr: 'Divider' },
    ui: { Text: 'span' },
    dialects: { githubAlerts: true }
  }, options)
)
```

---

## 2. Unified Cross-Library Semantic Base Components

The three official presets align common base components on unified semantic names and logical contracts, allowing the same MDX / MDC documents and blog posts to switch between UI libraries directly:

| Component | `content` | Core Props & Model | Description |
| --- | --- | --- | --- |
| `Card` | `'blocks'` | `title?` | Card container (each library adds extensions like `emphasis` / `footer` / `shadow`) |
| `Alert` | `'inline'` | `title?`, `tone?` | Alert banner (Astra / Element Plus) |
| `Divider` | `'none'` | None | Divider line; automatically routes native Markdown `---` |
| `Button` | `'inline'` | `press` event | Standard action button; compatible with `action="<id>.<method>"` and kits |
| `Slider` | `'none'` | `value`, `label?`, `min`, `max`, `step` | Numeric slider; supports two-way `bind` and hot-swapping libraries |
| `ProgressBar` | `'none'` | `value` (`0..100`), `label?` | Progress bar (avoids colliding with native `<progress>`) |
| `Checkbox` | `'inline'` | `checked` | Checkbox |
| `Switch` | `'inline'` | `checked` | Toggle switch |
| `TextField` | `'none'` | `value`, `label?`, `placeholder?`, `multiline?` | Single-line / multi-line text input (avoids colliding with `<input>` / `<textarea>`) |

All official presets share these common options:
- `prefix?: string`: Prepends a prefix to all exported component names (automatically rewriting component references in `markdown` as well, without affecting private `ui`)
- `include?: readonly Name[]` / `exclude?: readonly Name[]`: Subsets the components exposed to the model and runtime
- `markdown?: boolean | MarkdownRoutes`: Disables or overrides native Markdown routing (including `table` / `thead` / `tbody` / `tr` / `th` / `td` / `hr` / `img`)
- `layouts?: boolean`: Enables or disables the runtime's built-in responsive layouts
- `dialects?: DialectsConfig`: Enables or customizes Markdown dialect extensions for the preset (accepted by all three official presets)
- `labels?: Partial<...>`: Overrides default copy (defaults to English; can be configured for Chinese or other locales)

> [!TIP] One Document Contract Across All Three Official Presets
> The live preview below uses only the unified semantic base components—click **Code** to edit props inline and see `@intelligent-md/preset-astra` react immediately:

```mdx live title="Official Preset Semantic Components Showcase"
<Card title="AstraFoundry Preset Live Preview">
<Alert title="Ready out of the box" tone="success">Zero manual prop mapping—register a full suite of controls and native tables in one preset call.</Alert>
<ProgressBar label="Rollout progress" bind="presetDemo" value={80} tone="result" />
<Slider label="Adjust rollout" bind="presetDemo" />
<Row gap="md">
<NumberField label="Fine-tune value" bind="presetDemo" min={0} max={100} step={5} />
<Switch checked={true}>Auto-route native Markdown</Switch>
</Row>
<TextField label="Notes" placeholder="Supports controlled two-way binding…" />
</Card>
```

---

## 3. Official Presets Overview

### `@intelligent-md/preset-astra` (React 19 + `@astrafoundry/design`)

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra({ tableCard: true }),
    presetAstraCodeBlock(),
    presetAstraFunctionPlot()
  ]
})
```

- **Included components**: `Card`, `Alert`, `Badge`, `Divider`, `ProgressBar`, `Meter`, `Slider`, `NumberField`, `Checkbox`, `Switch`, `Toggle`, `TextField`, `Button`.
- **Native composite table & code block routing**: Routes `table` / `thead` / `tbody` / `tr` / `th` / `td` in `markdown` directly to the native `Table` suite from `@astrafoundry/design/ui`; adding `presetAstraCodeBlock()` routes fenced code blocks to the native `CodeBlock` from `@astrafoundry/design/beui/agents/code-block` (with built-in Shiki light/dark dual-theme highlighting, line numbers, and copy animations).
- **Standalone styles**: `@intelligent-md/preset-astra/style.css` does not require the host to configure Tailwind `@source` scanning on the preset directory.

### `@intelligent-md/preset-element-plus` (Vue 3 + `element-plus`)

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      table: 'el-table' // 'el-table' | 'styled' | false
    })
  ]
})
```

- **Included components**: `Row`, `Col`, `Divider`, `Image`, `Card`, `Alert`, `Tag`, `Statistic`, `Timeline`, `TimelineItem`, `ProgressBar`, `Slider`, `Checkbox`, `Switch`, `Rate`, `TextField`, `Button`.
- **Rich-text `ElTable` routing**: By default, renders native GFM tables via `ElTable` + `ElTableColumn` while preserving bold text, inline code, math formulas, and column alignment inside headers and cells—working identically in `<IntelligentMarkdown>` and `createMDCBlog`'s `ProseTable`; switch to `table: 'styled'` to avoid pulling in `ElTable`.
- **Custom image allowlist**: Use `images: { keys, resolve }` to restrict `Image`'s `src` to controlled local asset keys.

### `@intelligent-md/preset-reka` (Vue 3 + `reka-ui`)

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetReka } from '@intelligent-md/preset-reka'
import '@intelligent-md/preset-reka/style.css' // Omit to stay completely headless

const runtime = createIntelligentMD({
  presets: [presetReka()]
})
```

- **Included components**: `Card`, `Button`, `Slider`, `ProgressBar`, `Checkbox`, `Switch`, `Toggle`, `Divider`, `Accordion`, `AccordionItem`.
- **Built-in layouts enabled by default**: `layouts: true`, ready to pair directly with `Stack` / `Row` / `Grid` / `Box` / `Spacer`; `Divider` overrides the built-in divider and handles native `---`.
- **Optional theme styles**: Import `@intelligent-md/preset-reka/style.css` for a default look powered by `--imd-rk-*` CSS variables, or omit it for pure headless primitives.
