# Built-in Layouts, Markdown Dialects & Element Routing

[Quick Start](getting-started.md) · [UI Presets](presets.md) · [Components & UI Libraries](components.md) · [Blog Portability](blog-portability.md) · [Compatibility Matrix](COMPATIBILITY.md) · [API Reference](api.md)

This page consolidates four document-level capabilities of `intelligent-md`: built-in responsive layouts (`layouts`), opt-in Markdown dialect extensions (`dialects`), safe image policies and dimensions (`images`), and native Markdown element routing (`markdown`).

---

## 1. Built-in Layouts (`layouts`)

`createIntelligentMD()` includes 6 presentational layout components out of the box. The renderer outputs responsive Flex / Grid styles directly with no external UI library dependency. To delegate layout completely to the host UI library (such as Element Plus's `ElRow`/`ElCol`), pass `layouts: false` or register components with the same names in `components` to override them.

| Tag | MDX Lowercase Alias | `content` | Props & Defaults |
| --- | --- | --- | --- |
| `Stack` | `<stack>` | `'blocks'` | `gap='md'`, `align='stretch'`, `justify='start'` |
| `Row` | `<row>` | `'blocks'` | `gap='md'`, `align='center'`, `justify='start'`, `wrap=true` |
| `Grid` | `<grid>` | `'blocks'` | `gap='md'`, `columns=1` (integer `1..6`; wraps automatically on narrow screens with a `16rem` min track width) |
| `Box` | `<box>` | `'blocks'` | `padding='none'`, `width='auto'` (`'auto' \| 'full' \| 'fit'`) |
| `Spacer` | `<spacer />` | `'none'` | `size='none'` |
| `Divider` | `<divider />` | `'none'` | None |

Spacing enum values for `gap` / `padding` / `size` are `'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'` (corresponding to `0px`, `0.25rem`, `0.5rem`, `1rem`, `1.5rem`, `2rem`). `align` accepts `'start' | 'center' | 'end' | 'stretch'`; `justify` accepts `'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'`.

```mdx live title="Live Built-in Responsive Layout"
<Grid columns={2} gap="md">
<Card title="Progress & Slider">
<ProgressBar label="Completion" bind="layoutDemo" value={68} tone="result" />
<Slider label="Adjust progress" bind="layoutDemo" />
</Card>
<Card title="Form Primitives">
<Switch checked={true}>Enable streaming preview</Switch>
<Checkbox checked={true}>Preserve local state</Checkbox>
<TextField label="Notes" placeholder="Type anything to test live input…" />
</Card>
</Grid>
```

---

## 2. Markdown Dialects Switch (`dialects`)

To remain non-intrusive on standard CommonMark/GFM documents, `dialects` (`DialectsConfig = boolean | DialectOptions`) uses an **opt-in** design:
- **Omitted `dialects`**: Pure CommonMark/GFM (only `codeMeta: true` is enabled; all other 8 dialect flags default to `false`).
- **`dialects: false`**: Disables all 9 dialect flags (including `codeMeta`).
- **`dialects: true`**: Enables all 9 dialect flags.
- **`dialects: { ... }`**: Enables individual flags (`codeMeta` defaults to `true` unless set to `false`; all others default to `false`).

### All 9 `DialectOptions` Flags

| Flag | Syntax Example | Default | Notes |
| --- | --- | --- | --- |
| `githubAlerts` | `> [!NOTE]` / `> [!TIP]` / `> [!IMPORTANT]` / `> [!WARNING]` / `> [!CAUTION]` | `false` | Five GitHub Alert callout kinds |
| `obsidianCallouts` | `> [!TIP]- Title`, `> [!INFO]+`, `> [!abstract]` | `false` | Obsidian Callouts (15 kinds, 30+ aliases, custom titles, and `+`/`-` foldability) |
| `containers` | `:::tip Title\n...\n:::` | `false` | Docusaurus / VitePress / VuePress containers (**active in MDX format only**, so MDC `:::` component nesting is never affected) |
| `mkdocs` | `!!! note "Title"` / `??? warning` / `???+ tip` | `false` | MkDocs / Python-Markdown indented admonitions |
| `boldCallouts` | `> **Note:** ...` | `false` | Classic bold-prefix callouts |
| `kbd` | `<kbd>⌘K</kbd>` | `false` | Inline keyboard shortcut keys (parsed as `kbd` nodes) |
| `mark` | `==highlight==` or `<mark>highlight</mark>` | `false` | Inline highlights (parsed as `mark` nodes) |
| `autolinkLiterals` | `https://example.com`, `www.example.com`, `hi@example.com` | `false` | GFM autolink literals (bare URLs, `www.` domains, and emails auto-linked outside code spans) |
| `codeMeta` | ```` ```ts title="app.ts" {1,3-5} live ```` | `true` | Fenced code block info meta string (forwarded via `meta`) |

### 4-Layer Merge Precedence

`dialects` merges sequentially across four layers (`boolean` overrides the previous layer completely; an object shallow-merges onto the resolved previous layer; omitted inherits):
1. `preset.dialects` (merged left-to-right across `presets`)
2. `createIntelligentMD({ dialects })`
3. `runtime.open({ dialects })`
4. `parse({ dialects })` (applies directly when calling `@intelligent-md/parser` `parse()` or `convert()` standalone)

### Live Rendered Demonstration

The blocks below are rendered live by this documentation site with `dialects: true` (showing a GitHub Alert, an Obsidian foldable callout, `<kbd>`, and `==highlight==`):

> [!NOTE]
> This is a GitHub Alert enabled via `githubAlerts: true`, with inline <kbd>⌘K</kbd> and ==highlight==.

> [!TIP]- Click to expand Obsidian foldable callout (`obsidianCallouts: true`)
> Use `> [!TIP]-` for collapsed by default and `> [!TIP]+` for expanded by default. Without a custom `callout` route, foldable callouts fall back cleanly to native `<details><summary>`.

---

## 3. Image Policy & Dimensions (`images`)

- **Safe URL allowlist**: Markdown `![alt](url)` and safe static `<img>` tags allow `http://`, `https://`, and relative URLs by default while rejecting protocol-relative URLs (`//...`) and unsupported schemes such as `javascript:` or `data:` (emitting `UNSAFE_LINK` and falling back to text).
- **Disable or customize**: Pass `images: false` to block all images, or supply `ImageResolver = (url, info) => string | boolean | null | undefined` (returning `false`/`null`/`undefined` or throwing emits `IMAGE_BLOCKED` and falls back to text).
- **Safe static `<img />`**: Only `src`, `alt`, `title`, `width`, and `height` are accepted (tags with `on*`, `style`, or unknown attributes fall back to plain text; never injected via `innerHTML`).
- **MDC size suffix**: Under `format: 'mdc'`, trailing attributes like `![alt](url){width="480" height="300"}` (or `{:width="480"}`) are parsed directly into `ImageNode.width` / `ImageNode.height`.

---

## 4. Native Markdown Element Routing (`markdown`)

The `markdown` route table binds native Markdown elements to registered component names (supporting `replaceComponents` hot-swapping), direct components, or `MarkdownElementSpec` objects (`component`, `props`, `encode`, `mapProps`). All **15** `MarkdownElement` keys are supported:

- **Block & table elements**: `hr`, `img`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `blockquote`, `callout`, `code`
- **Inline elements**: `a`, `kbd`, `mark`, `checkbox` (GFM task-list checkbox; receives `{ checked, disabled }`)

```ts
const runtime = createIntelligentMD({
  components: { ElDivider, ElImage },
  markdown: {
    hr: 'ElDivider',
    img: 'ElImage',
    table: {
      component: MyDataTable,
      mapProps: ({ headers, rows, records, align }) => ({ columns: headers, data: records, align })
    },
    callout: MyCalloutCard, // Receives kind / dialect / title / titleContent / foldable
    kbd: MyKbd,             // Receives { value }
    mark: MyMark,
    checkbox: MyTaskCheckbox, // Receives { checked, disabled }
    code: MyCodeBlock       // Receives { code, lang, meta } (controlled by codeMeta)
  }
})
```

- **Safe auto-routing**: When `markdown` is omitted, overriding `Divider`, registering `Image` with a `src` prop, or registering a block-level `Table` (`content: 'blocks'`) automatically routes the corresponding Markdown syntax (disable individually with e.g. `{ hr: false }`).
- **Automatic fallback**: If an `img` route rejects a URL or `encode` throws, it falls back cleanly to a native `<img>`; if `callout` is unrouted, non-foldable callouts fall back to `<aside data-callout="...">` and foldable callouts fall back to `<details><summary>`.
- **Blog adapter sync**: `createMDXBlog` and `createMDCBlog` export corresponding Markdown / `Prose*` element wrappers automatically; see [Seamless Blog Portability](blog-portability.md).
