# Seamless Blog Portability Guide (MDX / MDC)

[Home](../../README.md) · [Getting Started](getting-started.md) · [Actions, Services & Model Integration](actions-services.md) · [API Reference](api.md) · [Syntax Compatibility](COMPATIBILITY.md)

`intelligent-md` lets you seamlessly port LLM-generated interactive documents to standard **MDX (`@mdx-js/mdx` v2/v3: Next.js, Astro, Docusaurus, Fumadocs, etc.)** and **MDC (`@nuxtjs/mdc` / Nuxt Content)** blog sites. Depending on whether your blog needs to preserve `bind` / `action` interactivity, two out-of-the-box paths are available:

1. **Zero-dependency static export (`mode: 'static'`)**: Normalizes output into pure standard `.mdx` / `.mdc` files—automatically freezing the current shared state, stripping runtime attributes, inserting required block blank lines, and escaping prose—so you can drop files straight into your blog content directory and render them with the blog's built-in compiler.
2. **Interactive portability (`@intelligent-md/react/blog` / `@intelligent-md/vue/blog`)**: Continues using your blog's native MDX / MDC compiler while preserving `bind` shared state, `id` / `action` routing, external service dispatch, built-in layouts, and the `FunctionPlot` / `Map` kits inside blog posts through a lightweight Provider and component wrappers.

---

## 1. Standards Compliance

- **YAML Frontmatter**: The parser natively supports `---\n...\n---` Frontmatter at the top of a document (silently buffered during streaming without flashing raw text). The parsed object is attached to `tree.frontmatter` and can be preserved, merged, or overridden on export.
- **Common Blog Markdown**: Supports images (with safe protocol validation), GFM tables (including column alignment), strikethrough (`~~text~~`), and task lists (`- [x]` / `- [ ]`).
- **Strict MDX v2/v3 Compatibility**:
  - Automatically inserts blank lines between block-level JSX tags and inner Markdown (headings, lists, tables, math) on export; inline components (such as `Button`) stay single-line text to avoid invalid `<button><p>...</p></button>` output.
  - Consistently outputs standard PascalCase component names (e.g., `<Stack>` rather than lowercase aliases like `<stack>`).
  - Automatically escapes `{`, `}`, `<`, and literal `$` (e.g., prices like `$100`) in prose while leaving inline math, block math, and code blocks untouched.
  - String props containing quotes or newlines are automatically serialized as standard JSX expressions `prop={"..."}`.
- **Standard `@nuxtjs/mdc` Compatibility**:
  - The parser supports both standard `@nuxtjs/mdc` **more colons outside, fewer inside** nesting (`::::stack` → `:::row` → `::spacer`) and streaming inner-incrementing syntax.
  - The exporter computes colon counts bottom-up by subtree depth, always outputting standard `@nuxtjs/mdc` nesting with more colons on outer containers.
  - `mdcProps: 'auto'` (default) emits compact inline `{key="val" :min="0"}` for simple props; when props contain backslashes (such as LaTeX `$\\sin x$`), single quotes (such as `f'(x)`), or newlines, it automatically upgrades to a standard MDC YAML props block (`--- ... ---`) to prevent `remark-mdc` inline escaping from breaking JSON. You can also explicitly specify `'inline'` or `'yaml'`.

---

## 2. Exporting Standard `.mdx` / `.mdc` from a Session or Raw Source

### Exporting from a Live Session (Freezing User-Adjusted State)

```ts
// Zero-dependency static mode: freezes the current state (e.g., slider dragged to zoom=15) and strips bind/action/args/id
const staticMdx = session.export({
  format: 'mdx',
  mode: 'static',
  frontmatter: { title: 'Hangzhou Day Trip', date: '2026-12-29', tags: ['travel'] },
  actionFallback: 'strip-attrs', // 'strip-attrs' | 'text' | 'drop'
  imports: {
    Stack: { from: '@intelligent-md/react/blog', imported: 'Stack' },
    Card: '@/components/Card'
  }
})

// Cross-format export to standard Nuxt Content MDC (even if the session originated as MDX)
const nuxtMdc = session.export({
  format: 'mdc',
  mode: 'static',
  frontmatter: { title: 'Hangzhou Day Trip' },
  mdcProps: 'auto' // 'auto' | 'inline' | 'yaml'
})
```

### Sanitizing Raw Model Output and Cross-Format Conversion

Even when `recoverDisplayProps: true` was enabled during streaming to repair model typos, `runtime.exportDocument` can produce clean files that compile cleanly under `@mdx-js/mdx` and `remark-mdc`:

```ts
const { content, diagnostics } = runtime.exportDocument({
  source: rawModelOutput,
  from: 'mdx',
  to: 'mdc',
  mode: 'static',
  recoverDisplayProps: true,
  componentMap: { Card: 'Callout' } // Remap to existing component names in the target blog
})
```

---

## 3. Having the Model Output Static, Portable Articles Directly

If your goal is generating purely static blog posts without `bind` / `action` interactivity, pass `mode: 'static'` and `frontmatter` to `generatePrompt`:

```ts
const contractJson = runtime.generatePrompt({
  format: 'mdx',
  mode: 'static',
  frontmatter: ['title', 'description', 'date', 'tags']
})
```

In static mode, the exported contract automatically hides `id`, `bind`, `action`, `args`, and `model`/`events`/`actions`, so the model outputs only standard Markdown, math formulas, and purely declarative components.

---

## 4. Preserving Interactivity in React MDX Blogs (Next.js / Astro / Docusaurus / Fumadocs)

Your blog continues using its existing MDX compiler (`@next/mdx`, `@astrojs/mdx`, Fumadocs, Docusaurus, etc.) without needing `<IntelligentMarkdown>`:

### Built-in Layouts Only (Zero Provider)

```tsx
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/react/blog'
import Post from './posts/hangzhou.mdx'

export default function Page() {
  return <Post components={{ Stack, Row, Grid, Box, Spacer, Divider }} />
}
```

### Full Preservation of `bind`, `action`, Services, and Kits

```tsx
// mdx-blog.tsx
import { createMDXBlog } from '@intelligent-md/react/blog'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'
import { Card, Slider, Button } from './components/ui'

export const mdxBlog = createMDXBlog({
  components: {
    Card,
    Slider,
    Button: { component: Button, events: { press: 'onClick' } },
    FunctionPlot: functionPlotView({ Plot, Slider, Button: { component: Button, events: { press: 'onClick' } }, Text: 'span' })
  },
  services: { geocode },
  layouts: true
})

// pages/blog/[slug].tsx
import Post from './posts/hangzhou.mdx'
import { mdxBlog } from './mdx-blog'

export default function BlogPost() {
  return (
    <mdxBlog.Provider initialState={{ zoom: 12 }}>
      <Post components={mdxBlog.components} />
    </mdxBlog.Provider>
  )
}
```

> [!TIP]
> Even if a post forgets to wrap itself in `<mdxBlog.Provider>`, components rendered via `mdxBlog.components` still mount cleanly with independent local state and will not throw.

---

## 5. Preserving Interactivity in Vue / Nuxt Content Blogs (`@nuxtjs/mdc`)

```ts
// plugins/intelligent-md-blog.ts
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'
import Card from '~/components/Card.vue'
import Slider from '~/components/Slider.vue'
import Button from '~/components/Button.vue'

export const mdcBlog = createMDCBlog({
  components: {
    Card,
    Slider,
    Button,
    FunctionPlot: functionPlotView({ Plot, Slider, Button, Text: 'span' })
  },
  services: { geocode },
  layouts: true
})
```

Registration and usage:
- **One-line Vue plugin registration**: `app.use(mdcBlog.plugin)` (automatically registers `IntelligentMDBlogProvider`, PascalCase components, and hyphenated kebab-case components while avoiding collisions with native HTML tags like `button` and `map`).
- **Pass directly to an MDC renderer**: `mdcBlog.components` includes both PascalCase (`FunctionPlot`, `Stack`) and kebab-case (`function-plot`, `stack`) keys, ready for `<MDCRenderer>` or custom AST renderers.
- **Post-level interactive state**: Wrap the post body with `<IntelligentMDBlogProvider :initial-state="{ zoom: 12 }">` to enable cross-component `bind` synchronization and `action` routing; without the wrapper, components still run independently.

---

## 6. Routing Native Markdown Syntax to Bound Components (Tables / Images / Dividers)

To let LLMs output 100% portable native Markdown (`---`, `![alt](url)`, `<img src="..." width="480" />`, GFM tables, `[link](url)`, `> quote`, code blocks) while still rendering with your host's own UI component library (such as `ElDivider`, `ElImage`, `ElTable`, `RekaSeparator`, `Separator`, etc.), use the `markdown` routing table to bind native Markdown elements to registered or direct components:

```ts
const runtime = createIntelligentMD({
  components: { ElDivider, ElImage },
  markdown: {
    hr: 'ElDivider',                         // `---` reuses the registered ElDivider (supports hot-swapping via replaceComponents)
    img: 'ElImage',                          // `![alt](url)` and safe `<img ... />` reuse ElImage's props/encode
    table: {
      component: MyDataTable,                // Supports connecting data-driven table components directly
      mapProps: ({ headers, rows, records, align }) => ({ columns: headers, data: records, align })
    },
    blockquote: MyCallout,
    a: MyLink,
    code: MyCodeBlock
  }
})
```

- **Safe Auto-Routing**: When `markdown` is omitted, if the host explicitly overrides `Divider`, registers an `Image` with a `src` prop, or registers a block-level `Table` (`content: 'blocks'`), the corresponding native Markdown automatically routes to those components; pass `markdown: { hr: false }` to disable individually.
- **Automatic Fallback**: If the registered component routed from `img` enforces a schema allowlist (for example, `ElImage` accepting only local asset keys) or `encode` throws, unmatched external image URLs gracefully fall back to a native `<img>` without throwing or interrupting prose.
- **Synced to Blog Adapters**: `createMDXBlog({ presets, components, markdown })` automatically exports `hr`/`img`/`table`/`thead`/`tbody`/`tr`/`th`/`td`/`a`/`blockquote`, and `createMDCBlog({ presets, components, markdown })` automatically exports `ProseHr`/`ProseImg`/`ProseTable`/`ProseThead`/`ProseTbody`/`ProseTr`/`ProseTh`/`ProseTd`/`ProseA`/`ProseBlockquote`, so statically compiled blog output uses the exact same composite tables and UI presets.

```mdx live title="Native Markdown Routing & Portable Components"
---
title: Portable Interactive Post
date: 2026-12-30
---

The divider and GFM table below are plain Markdown, automatically routed to the official `@astrafoundry/design` `Separator` and `Table` primitives:

---

| Syntax | Runtime Rendering | Static Blog Export |
| :--- | :--- | :--- |
| `---` | `Separator` | Standard thematic break |
| GFM table | Official `Table` suite | Standard GFM table |

<Card title="Interactive State (frozen on static export)">
<ProgressBar label="Reading progress" bind="blogDemo" value={72} tone="result" />
<Slider label="Drag to adjust" bind="blogDemo" />
</Card>
```
