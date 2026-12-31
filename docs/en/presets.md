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
    components: {
      Slider: {
        component: MySlider,
        contract: { content: 'none', props: { track: { type: 'string', required: true } } }
      }
    },
    ui: { Text: 'span' },
    dialects: { githubAlerts: true }
  }, options)
)
```

---

## 2. Preset Contract

The official UI presets share component contracts in `presets/contract` (`@intelligent-md/preset-contract`). Each preset decides which components to wrap, which to register by default, and which to enable through `optional`. When both presets implement a component, they share its name, content type, props, defaults, bindings, events, and streaming preview rules. The model receives only the registered contracts.

**Third-party presets can define their own contracts** with `definePreset`. Even when a component shares a name with an official component, the runtime uses the final registered contract. Third-party presets can work independently of `@intelligent-md/preset-contract`.

### Current defaults in the official presets

AstraFoundry, Ant Design, Element Plus, and Nuxt UI share **14 components**. Astra also provides `CodeBlock`, while Element Plus and Ant Design also provide `Image`. For portable documents, use Markdown code fences and `![Description](/cover.png)`. These render as native HTML when the preset lacks a matching component. Explicit component tags require a registered component.

| Feature | Components | Usage |
| --- | --- | --- |
| Structure | `Card`, `Divider` | Cards accept an optional `title` and block content. Markdown `---` also renders a divider. |
| Code | `CodeBlock` (Astra) | Other presets render code fences as `<pre><code>`. The explicit component accepts `code` with optional `lang` and `meta`. |
| Images | `Image` (Element Plus, Ant Design) | Astra and Nuxt UI render Markdown images as `<img>`. The explicit component accepts `src`, `alt`, `title`, `width`, `height`, and `fit`. |
| Feedback and status | `Alert`, `Badge` | Inline content with `neutral`, `info`, `success`, or `danger` as `tone`. Alerts accept `title`. Badges support `variant="soft"` or `"outline"`. |
| Measurements | `ProgressBar`, `Meter` | Use `ProgressBar` for task progress and `Meter` for usage within a range. Both accept a `value` from 0 to 100, an optional `label`, and a shared numeric `bind`. |
| Numeric inputs | `Slider`, `NumberField` | `value`, `label`, `min`, `max`, `step`. The default range is 0–100 with step 1. Minimum step is 0.001. |
| Text input | `TextField` | String `value` with `label`, `placeholder`, and `multiline`. |
| Single select | `Select` | Supply a nonempty `options` array of `{ label, value, disabled? }` entries with nonempty string labels and values. The control accepts `label`, `placeholder`, `disabled`, and a string `value`. |
| Boolean selection | `Checkbox`, `Switch` | Boolean `checked`, inline text, and optional `label` for accessibility. |
| Toggle button | `Toggle` | Boolean `pressed` defaults to `false`. Provide inline text and share a `bind` with `Switch` or `Checkbox`. |
| Actions | `Button` | Inline text and a `press` event for `action`. Choose `primary`, `secondary`, or `ghost` as `variant`. |

Element Plus uses `ElTag`, `ElInputNumber`, and `ElCheckboxButton`; Ant Design uses `Tag`, `InputNumber`, and `Button` (`aria-pressed`); Nuxt UI wires up `UCard`, `USelect`, `UInputNumber`, and `UToggle`. In all four default presets, the slider and number field below update the same progress bar.

```mdx
<Card title="Reading plan">
<Badge tone="success" variant="outline">In progress</Badge>
<ProgressBar label="Read" bind="reading" value={65} />
<Slider label="Adjust progress" bind="reading" />
<NumberField label="Fine-tune" bind="reading" step={5} />
<Divider />
<Select label="Reading time" placeholder="Choose a time" bind="period" options={[{"label":"Morning","value":"am"},{"label":"Evening","value":"pm"}]} />
<Switch bind="reminder">Enable reminders</Switch>
<Checkbox bind="reminder">Receive reading reminders</Checkbox>
<Toggle bind="reminder">Reading reminders</Toggle>
<Meter label="Bookshelf storage used" value={45} />
</Card>
```

`Select` displays the option label and writes the option value to the bound state. Choosing Evening sets `period` to `"pm"`. Assign unique values to the options. If a value repeats, only the first option appears. The initial value defaults to `""`. If the bound value has no matching option, the control displays the placeholder and preserves that value.

### Code blocks

With the Astra preset, `IntelligentMarkdown` routes fenced code to Astra’s built-in `CodeBlock` with Shiki syntax highlighting, line numbers, and a button to copy the original text. Install `shiki` and `motion` for Astra. Inline code stays inline. Supported grammars are TypeScript, TSX, Bash, JSON and Diff, with aliases such as `js` and `sh`. Unknown languages render as plain text.

```ts title="app.ts" {2} wrap
const count = 3
console.log(count)
```

In Astra, the fence above names the file, highlights line 2 and wraps long lines. Add `no-line-numbers` to hide the gutter. Astra accepts `codeBlock: { showLineNumbers: false, maxHeight: 320, copyable: true }`. Use `markdown: { code: false }` to keep native fences while retaining the explicit component.

### Optional features

`optional` defaults to `false`. Pass an array to select individual features or `true` for every extension supplied by that UI preset.

| Option | AstraFoundry | Element Plus | Ant Design | Nuxt UI |
| --- | --- | --- | --- | --- |
| `statistic` | — | `Statistic` with precision, prefix, and suffix | `Statistic` with precision, prefix, suffix, and status color | — |
| `image` | — | Enables `previewSrcList`, `initialIndex`, and `previewTeleported` for the `Image` viewer | Enables lightbox `preview`, `previewSrcList`, and `initialIndex` for `Image` | — |
| `timeline` | — | `Timeline` and `TimelineItem` | `Timeline` and `TimelineItem` | `Timeline` and `TimelineItem` |
| `rate` | — | `Rate` for star ratings | `Rate` for star ratings (`Rate`) | `Rate` for star ratings (`UInputRating`) |
| `nativeProps` | `Card.emphasis`, `ProgressBar.tone`, and number field button labels | Card shadows, alert icons and `warning`, `Badge.round` and extra tones, circular progress, `Slider.showInput`, switch text, button colors, and other library props | Card variant/size/hoverable, alert icon/closable/banner, solid and extra badge tones, circular progress, switch text, button `danger`/`shape`/`block`, divider variants, and more | Card variant/description, alert variant/close, badge sizes/variants, progress colors/sizes, slider `tooltip`/colors, button `block`/`color`/`size`, divider variants, and more |

```ts
presetElementPlus({ optional: ['statistic', 'image', 'timeline'] })
presetAntDesign({ optional: ['statistic', 'image', 'timeline', 'rate', 'nativeProps'] })
presetNuxtUI({ optional: ['timeline', 'rate', 'nativeProps'] })
presetAstra({ optional: ['nativeProps'] })
```

**When migrating existing documents**, rename Element Plus `Tag` to `Badge` (`::badge` in MDC) and remove `tag` from `optional`. Enable `nativeProps` for `round`, `tone="primary"`, or `tone="warning"`. `include`, `exclude`, and `prefix` apply after assembly. `include` filters enabled components. Enable the same features in your blog adapter. The `images` option configures asset keys independently. To open a preview on click, enable `optional: ['image']` and pass `previewSrcList` to `Image`.

**Standalone kits** are imported directly from their kit packages. For an interactive [function plot](function-plot.md), install `@intelligent-md/function-plot` and add `presetFunctionPlot()` (root entry for Vue, `/react` for React); it automatically reuses the active UI preset's private controls.

### Layouts, Markdown, and streaming

- Built-in layouts default to off across all four official presets. Use `layouts: true` to enable `Stack`, `Row`, `Grid`, `Box`, and `Spacer`.
- All four presets route Markdown dividers, task lists, and GFM tables. Element Plus and Ant Design also route Markdown images to `Image` by default (use `markdown: { img: false }` for native `<img>` rendering while keeping the explicit `Image` component).
- `Card` and `Alert` can preview as soon as `title` arrives. `Slider`, `NumberField`, `ProgressBar`, `Meter`, and `TextField` can preview once `label` arrives. These props are optional on a completed tag. `Select` and `Checkbox` wait for the closing tag. See [Streaming and skeletons](streaming.md).
- `skeletons` enables library-specific placeholders. It defaults to on for Element Plus and off for the other presets. The private `ui.Text` control is `strong` in Astra and `span` in the other presets; all four provide complete private `ui` controls (`Text`, `Slider`, `NumberField`, `Button`) so `@intelligent-md/function-plot` works out of the box.

### Shared preset options

All four official presets share these common options:
- `prefix?: string`: Prepends a prefix to all exported component names (automatically rewriting component references in `markdown` as well, without affecting private `ui`)
- `include?: readonly Name[]` / `exclude?: readonly Name[]`: Subsets the components exposed to the model and runtime
- `markdown?: boolean | MarkdownRoutes`: Disables or overrides native Markdown routing (including `table` / `thead` / `tbody` / `tr` / `th` / `td` / `hr` / `img` / `code` / `checkbox`)
- `layouts?: boolean`: Enables or disables the runtime's built-in responsive layouts
- `dialects?: DialectsConfig`: Enables or customizes Markdown dialect extensions for the preset
- `labels?: Partial<...>`: Overrides default copy (defaults to English; can be configured for Chinese or other locales)

> [!TIP] Astra extensions
> This demo enables built-in layouts and shares progress between Astra's `NumberField` and `Slider`. Click **Code** to change the step and see how the inputs stay in sync.

```mdx live title="Astra: Link a Slider and Number Field"
<Card title="AstraFoundry Preset Live Preview">
<Alert title="Ready out of the box" tone="success">Zero manual prop mapping—register a full suite of controls and native tables in one preset call.</Alert>
<ProgressBar label="Rollout progress" bind="presetDemo" value={80} />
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
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra({ optional: ['nativeProps'], tableCard: true }),
    presetFunctionPlot()
  ]
})
```

- Astra uses the native `Table` suite and `CodeBlock`. The standalone `presetAstraCodeBlock()` route remains available for existing integrations.
- **Standalone styles**: `@intelligent-md/preset-astra/style.css` does not require the host to configure Tailwind `@source` scanning on the preset directory.

### `@intelligent-md/preset-element-plus` (Vue 3 + `element-plus`)

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      optional: ['statistic', 'image', 'timeline'],
      table: 'el-table' // 'el-table' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **Rich-text `ElTable` routing**: By default, renders native GFM tables via `ElTable` + `ElTableColumn` while preserving bold text, inline code, math formulas, and column alignment inside headers and cells—working identically in `<IntelligentMarkdown>` and `createMDCBlog`'s `ProseTable`; switch to `table: 'styled'` to avoid pulling in `ElTable`.
- **Custom image allowlist**: Use `images: { keys, resolve }` to restrict `Image`'s `src` to controlled local asset keys.

### `@intelligent-md/preset-ant-design` (React 18 / 19 + `antd` 6)

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-ant-design/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAntDesign({
      skeletons: true,
      optional: ['statistic', 'image', 'timeline', 'rate', 'nativeProps'],
      table: 'antd-table' // 'antd-table' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **Native theme integration**: Automatically inherits the host `<ConfigProvider>` theme (including dark algorithm and custom design tokens) with zero Ant Design v6 deprecation warnings.
- **Rich-text `Table` and image allowlist**: Routes native GFM tables through Ant Design's `Table` while preserving rich cell nodes and column alignment in both `<IntelligentMarkdown>` and `createMDXBlog` (or switch to `table: 'styled'`); `images: { keys, resolve }` and `optional: ['image']` enable controlled local asset keys and `Image.PreviewGroup` lightbox previews.
- **Dedicated skeletons and kit `ui`**: Supports `skeletons: true` (backed by Ant Design `Skeleton` primitives) and provides complete private `ui` controls for `@intelligent-md/function-plot/react`.

### `@intelligent-md/preset-nuxt-ui` (Vue 3 + `@nuxt/ui` 4)

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-nuxt-ui/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetNuxtUI({
      skeletons: true,
      optional: ['timeline', 'rate', 'nativeProps'],
      table: 'card' // 'card' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **Host environment setup**: Enable the `@nuxt/ui` module in Nuxt apps. In Vue + Vite apps, add `@vitejs/plugin-vue` and `@nuxt/ui/vite` to your Vite plugins, install the default export of `@nuxt/ui/vue-plugin` via `app.use(ui)`, and import `@import "tailwindcss";` followed by `@import "@nuxt/ui";` in your global stylesheet (pass `{ router: false }` to the Vite plugin when not using Vue Router; enable `allowArbitraryExtensions: true` if TypeScript typechecks `.vue.d.ts` files directly).
- **Plain-Node contract usability**: Lazy-loads `@nuxt/ui/components/*.vue` via `defineAsyncComponent`, so contract registration, `generatePrompt()`, and server-side validation work in plain Node without Vite or Nuxt.
- **Design tokens & native primitives**: Wires native `UToggle` and `UInputRating`, plus `--ui-*` token-styled timeline, table, skeleton, and `.imd-function` plot themes that automatically follow Nuxt UI light and dark modes.

---

## 4. Chart Extension Presets (Charts)

`@intelligent-md/preset-contract/charts` defines 4 bounded, cross-library chart contracts. Each UI preset ships an opt-in `/charts` subpath entry whose chart engine is declared as an optional peer dependency—adding zero bundle or dependency overhead unless used.

### Shared chart contracts

| Component | Purpose | Props | Streaming preview |
| --- | --- | --- | --- |
| `BarChart` | Grouped / stacked bar chart | `title?`, `unit?`, `labels` (1–48 items), `series` (1–8 `{ name, values }` entries), `stacked?`, `legend?`, `height?` (160–640, default 300) | Streams progressively once `labels` and `series.values` arrive |
| `LineChart` | Single / multi-series line chart | Same as above, plus `smooth?` and `points?` | Same as above |
| `AreaChart` | Smooth / stacked area chart | Same as above, plus `stacked?` and `smooth?` | Same as above |
| `PieChart` | Pie / donut chart | `title?`, `unit?`, `items` (1–16 `{ label, value >= 0 }` entries), `donut?`, `legend?`, `height?` | Streams progressively once `items` arrives |

The same MDX / MDC document runs unmodified across all three chart backends:

```mdx
<BarChart title="Quarterly Traffic" unit="k" labels={["Q1","Q2","Q3","Q4"]} series={[{"name":"Desktop","values":[120,150,180,210]},{"name":"Mobile","values":[80,110,145,190]}]} stacked={true} />
<LineChart title="Growth Trend" unit="k" labels={["Q1","Q2","Q3","Q4"]} series={[{"name":"Desktop","values":[120,150,180,210]}]} smooth={true} points={true} />
<PieChart title="Channel Share" unit="%" items={[{"label":"Organic","value":52},{"label":"Community","value":31},{"label":"Direct","value":17}]} donut={true} />
```

### Integrating the chart extensions

| Subpath Entry | Factory | Engine | Optional Host Dependencies |
| --- | --- | --- | --- |
| `@intelligent-md/preset-element-plus/charts` | `presetElementPlusCharts()` | ECharts (SVG renderer) | `echarts`, `vue-echarts` |
| `@intelligent-md/preset-ant-design/charts` | `presetAntDesignCharts()` | Ant Design Charts (G2) | `@ant-design/charts` |
| `@intelligent-md/preset-nuxt-ui/charts` | `presetNuxtUICharts()` | Nuxt UI `UChart` (TanStack Charts) | `@tanstack/charts` |

```ts
// Element Plus + ECharts (Vue 3)
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
const elRuntime = createIntelligentMD({
  presets: [presetElementPlus(), presetElementPlusCharts()]
})

// Ant Design + Ant Design Charts (React 18 / 19)
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetAntDesignCharts } from '@intelligent-md/preset-ant-design/charts'
const antRuntime = createIntelligentMD({
  presets: [presetAntDesign(), presetAntDesignCharts({ skeletons: true })]
})

// Nuxt UI + TanStack Charts (Vue 3)
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetNuxtUICharts } from '@intelligent-md/preset-nuxt-ui/charts'
const nuxtRuntime = createIntelligentMD({
  presets: [presetNuxtUI(), presetNuxtUICharts({ skeletons: true })]
})
```

- **Shared options**: All three chart extensions support `prefix`, `include`, `exclude`, `skeletons`, `animate` (defaults to `false` to prevent replay jitter during streaming), and `labels: { loading }`.
- **Element Plus (ECharts)**: Also accepts `autoresize` (default `true`) and `colors`, lazy-loading the ECharts renderer via `defineAsyncComponent`.
- **Ant Design Charts**: Lazy-loads `@ant-design/charts` via `React.lazy`, and supports `theme: 'auto' | 'classic' | 'classicDark'` (defaults to `'auto'`, detecting host `<ConfigProvider>` light/dark themes automatically).
- **Nuxt UI (TanStack Charts)**: Wraps `<UChart>` with `--ui-chart-*` light/dark theme tokens and supports `colors` and `tooltip` (defaults to `true`; wrap the app root in `<UApp>` when tooltips are enabled, or pass `tooltip: false` when mounting standalone).
