# intelligent-md

English | [简体中文](README.zh-CN.md)

Render streaming Markdown and declarative components (an MDX / MDC subset) into **Vue 3** or **React 18 / 19** pages. Readers can adjust sliders, zoom maps, and click locate buttons before a response finishes streaming; if an individual component has broken syntax or throws during rendering, surrounding prose and healthy controls stay interactive.

This repository is currently a private pnpm workspace (package entry points resolve directly to TypeScript source files and are not yet published to npm).

## Documentation

| Document | Contents |
| --- | --- |
| [Getting Started](docs/en/getting-started.md) | Package architecture, preset & custom integration for Vue 3 / React 18+, MDX / MDC switching, streaming sessions, and math formulas |
| [UI Presets Guide](docs/en/presets.md) | `definePreset` / `presets` composition and official presets for AstraFoundry, Element Plus, and Reka UI |
| [Component Registration & UI Library Adaptation](docs/en/components.md) | `ComponentContract`, `Shape` validation, third-party library mapping, built-in layouts, `useComponents`, and runtime library hot-swapping |
| [Compile-Time Contract Extraction](docs/en/compiler.md) | `@intelligent-md/compiler` and Vite plugin for extracting contracts directly from TypeScript props & components |
| [Markdown Dialects & Native Routing](docs/en/markdown.md) | GFM, math formulas, callout dialects, fenced code blocks, and routing native Markdown elements to UI components |
| [Streaming Rendering, Preview & Fault Tolerance](docs/en/streaming.md) | Default `preview`, `partial` / `atomic` / `require`, skeleton placeholders, text/math streaming animations, error boundaries, and diagnostic codes |
| [State, Actions, Services & Model Integration](docs/en/actions-services.md) | `bind` state sync, `id` / `action` routing, external service permissions & scheduling, and `generatePrompt` for LLM integration |
| [Seamless Blog Portability (MDX / MDC)](docs/en/blog-portability.md) | Standard MDX v2/v3 and `@nuxtjs/mdc` export, cross-format conversion, static freezing, and lightweight blog adapters |
| [Function Plot Kit](docs/en/function-plot.md) | Integrating `@intelligent-md/function-plot` across React, Vue 3, safe math expressions, and SVG theming |
| [Map Kit](docs/en/map.md) | Integrating `@intelligent-md/map` with model-drawn POIs/routes and third-party map SDK adapters |
| [API Reference](docs/en/api.md) | All public APIs and type signatures for `core`, `parser`, `runtime`, `compiler`, `vue`, and `react` |
| [Syntax Compatibility](docs/en/COMPATIBILITY.md) | MDX / MDC input conventions, parser quotas, and fault-tolerant fallback boundaries |
| [Playground & Chat Debugging](docs/en/chat.md) | Local mock chat, OpenAI-compatible API connection, and playground guides |
| [Canonical Examples](docs/en/examples/README.md) | Dual-format canonical inputs, expected semantic trees, and fault-recovery test fixtures |

## Running the Demos

Requires Node.js 22.18.0 or later and pnpm 11.8.0. Running the local demos requires no model API key or external geocoding service:

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

| URL Suffix | What You Can Verify |
| --- | --- |
| `/` | Landing site (React 19 + `@astrafoundry/design`): built-in live interactive preview stage, entry points for 3 ready-to-use UI libraries, quick-start snippets, and package architecture overview |
| `?docs` or `?docs=<slug>` | Online docs hub (rendered by `@intelligent-md/react` across bilingual English & Chinese docs via `?lang=en`/`?lang=zh`): full-text search (`⌘K`), table of contents outline, inline `mdx live` / `mdc live` sandboxes, Markdown callout dialects, and example source preview |
| `?element` or `?element&chat` | [Element Plus Playground](docs/en/chat.md#element-plus-playground-element): Vue 3 + Element Plus + Vue ECharts, 18 editable examples (including blog), accurate skeleton placeholders, and multi-turn chat |
| `?astra` or `?astra&chat` | [AstraFoundry Playground](docs/en/chat.md#astrafoundry-playground-astra): React 19 + `@astrafoundry/design/ui` + `@intelligent-md/function-plot/react`, 10 editable examples (including blog), light/dark themes, and multi-turn chat |
| `?reka` or `?reka&chat` | [Reka UI Playground](docs/en/chat.md#reka-ui-playground-reka): Vue 3 + `reka-ui` + `@intelligent-md/function-plot` + Leaflet loading OpenStreetMap by default, supporting [model-drawn POIs and routes](docs/en/map.md#letting-the-model-mark-places-and-draw-routes) and offline schematic switching, 8 editable examples, built-in responsive layouts, and runtime library hot-swapping |

## Minimal Integration

### Vue 3 (`presetElementPlus`)

```ts
import { createApp, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({ presets: [presetElementPlus()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## Reading Plan\n\n<ProgressBar bind="p" label="Progress" value={65} />\n<Slider bind="p" label="Progress" />')
session.finish()

createApp({ render: () => h(IntelligentMarkdown, { session }) }).mount('main')
```

### React 19 (`presetAstra`)

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({ presets: [presetAstra()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## Reading Plan\n\n<ProgressBar bind="p" label="Progress" value={65} />\n<Slider bind="p" label="Progress" />')
session.finish()

createRoot(document.querySelector('main')!).render(
  <StrictMode><IntelligentMarkdown session={session} /></StrictMode>
)
```

> To register bare custom components directly or switch to MDC (`format: 'mdc'` with `::progress-bar` / `::slider`), see [Getting Started](docs/en/getting-started.md) and [Component Registration](docs/en/components.md). Call `session.dispose()` when unmounting a page or component.

## Repository Structure

| Path | Description |
| --- | --- |
| `packages/core` | Contracts, semantic tree, diagnostic types, and validation primitives (framework-agnostic, zero DOM dependencies) |
| `packages/parser` | Incremental Markdown / MDX / MDC parser, streaming preview, and fault-tolerant recovery |
| `packages/runtime` | Registry, sessions, shared state, action routing, service scheduling, and `generatePrompt` |
| `packages/compiler` | Compile-time automatic contract extraction and Vite plugin (`@intelligent-md/compiler` / `@intelligent-md/compiler/vite`) |
| `packages/vue` | Vue 3 renderer (`@intelligent-md/vue`) |
| `packages/react` | React 18/19 renderer (`@intelligent-md/react`) |
| `kits/map` | Optional map kit (`@intelligent-md/map`, shared by Vue and React with [Google, Mapbox, OSM, AMap, and Apple Maps adapters](docs/en/map.md#integrating-third-party-maps)) |
| `kits/function-plot` | Optional general-purpose function plot kit (`@intelligent-md/function-plot`, with Vue and React entry points) |
| `presets/astra`, `presets/element-plus`, `presets/reka` | Official UI preset packages (`@intelligent-md/preset-astra`, `@intelligent-md/preset-element-plus`, `@intelligent-md/preset-reka`) |
| `docs/examples` | Dual-format canonical inputs, expected semantic trees, and fault-recovery examples ([guide](docs/en/examples/README.md)) |
| `playground/`, `tests/` | Landing site and three ready-to-use UI library demos (Element Plus / AstraFoundry / Reka UI), unit tests, and Playwright browser tests |

## Checks & Build

```sh
pnpm run check
pnpm exec playwright install chromium
pnpm run test:browser
pnpm run benchmark
pnpm run build
pnpm run build:playground
pnpm run preview
```

If Chromium is already installed, set `CHROMIUM_PATH` to the executable path to skip browser installation. `check` runs type-checking, ESLint, DOM-free tests, and Vue/React jsdom tests; `pnpm run build` builds static assets to `dist/` for Cloudflare Workers via `wrangler.jsonc`, while `pnpm run build:playground` and `pnpm run preview` build and preview locally.
