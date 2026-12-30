# Playground Landing Site & Multi-Turn Chat Debugging

[Project Home](../../README.md) · [Landing Site](../../playground/site/main.tsx) · [Element Plus](../../playground/element/main.ts) · [AstraFoundry](../../playground/astra/main.tsx) · [Reka UI](../../playground/reka/main.ts) · [Server Proxy](../../playground/shared/server.ts)

All three Playgrounds use the official UI presets (`@intelligent-md/preset-element-plus`, `@intelligent-md/preset-astra`, `@intelligent-md/preset-reka`) paired with ready-made UI libraries (Vue 3: `element-plus` + `vue-echarts` / `reka-ui`; React 19: `@astrafoundry/design`).

## Launch Modes & Model Chat Modes

Run `pnpm install --frozen-lockfile` at the workspace root, then choose a launch mode:

| Launch Mode | Chat Data Source | Connects to External Models? |
| --- | --- | --- |
| `pnpm dev:chat` | An HTTP-compatible endpoint on a temporary loopback port returning preset SSE streams by topic, labeled "Local Mock" | No; external model configuration is ignored |
| `pnpm dev` (with `.env.local` configured) | Requests the configured model via Vite's local dev proxy `/api/chat` (API key never enters the browser) | Calls the configured endpoint after clicking Send |
| `pnpm dev` (no model configured) or static build `pnpm preview` | 1. All 3 UI library examples support local editing and streaming replay<br>2. When switching to "Model Chat", you can enter your own OpenAI-compatible API credentials (BYOK) and connect directly from the browser | Connects directly to the target URL only when the user fills in credentials and sends |

## Landing Site (`/`)

Visit the root path `/` to open the landing site ([playground/site/main.tsx](../../playground/site/main.tsx)), built with `@astrafoundry/design`, featuring:

- **Interactive Live Preview Stage**: Switch between "Interactive Function Plot", "Two-Way State Sync", and "Partial Fault Recovery" as well as `MDX / MDC`, edit the source directly, or replay streaming output.
- **Three Ready-to-Use UI Library Cards**: Jump directly into the editor mode or chat mode for Element Plus, AstraFoundry, or Reka UI.
- **Core Capabilities, Quick Integration Snippets & Package Table**: Includes one-click code copy and light/dark theme switching.

## Online Docs Hub (`?docs`)

Visit `?docs` or `?docs=<slug>` (such as `?docs=components`, `?docs=api`, or `?docs=streaming#4-display-prop-recovery-recoverdisplayprops`) to open the online docs hub. Rendered directly by `@intelligent-md/react` across bilingual English & Chinese documentation (switching via `?lang=en` / `?lang=zh` across `README.md`, `docs/*.md`, `docs/en/*.md`, `COMPATIBILITY.md`, and `docs/examples/`), it supports inline interactive `mdx live` / `mdc live` sandboxes, Markdown callout dialects, `⌘K` full-text search, a right-hand table of contents, seamless in-app relative links and anchor jumps, an example source drawer, and light/dark theme switching.

## Element Plus Playground (`?element`)

[Element Plus Playground](../../playground/element/main.ts) uses `@intelligent-md/preset-element-plus`, `element-plus`, and on-demand `vue-echarts` (with built-in layouts disabled in favor of `ElRow` / `ElCol`), and includes 18 dual-format examples:

| Group | Examples | `example` URL Parameter |
| --- | --- | --- |
| Basic Examples | Reading Plan, Weekly Report, Hangzhou Itinerary, Experience Feedback | `reading`, `report`, `itinerary`, `feedback` |
| Chat Examples | Mean Value Theorem, Bar Chart, Metric Cards, Aircraft Comparison, Terminal, Math Proof, Map, Quadratic Function, Function Comparison | `mean-value`, `bars`, `metrics`, `aircraft`, `terminal`, `proof`, `map`, `quadratic`, `functions` |
| Docs Examples | Hangzhou Day Trip, Streaming Itinerary, Built-in Layout, Partial Fault Tolerance, Blog Portability | `tour`, `stream`, `layout`, `recovery`, `blog` |

All chart components load ECharts on demand and provide matched-height skeleton placeholders and partial-prop streaming previews.

## AstraFoundry Playground (`?astra`)

[AstraFoundry Playground](../../playground/astra/main.tsx) uses React 19, `@intelligent-md/preset-astra`, `@astrafoundry/design/ui`, and `@intelligent-md/function-plot/react`, supports light/dark theme switching, and includes 10 editable examples:

- Interaction & layout: `reading`, `dashboard`, `feedback`, `tour`, `layout`, `stream`, `recovery`, `blog`
- Parameterized general-purpose function plots: `quadratic`, `functions`

## Reka UI Playground (`?reka`)

[Reka UI Playground](../../playground/reka/main.ts) uses Vue 3, `@intelligent-md/preset-reka`, `reka-ui` headless primitives, `@intelligent-md/function-plot`, and `@intelligent-md/map` (using OpenStreetMap tiles by default) with runtime built-in layouts kept enabled:

- 8 editable examples: `reading`, `map`, `quadratic`, `functions`, `layout`, `controls`, `stream`, `recovery`
- Open `?reka&example=map` to edit [POI markers and routes](map.md#letting-the-model-mark-places-and-draw-routes). The basemap loads online tiles while place lookups use local data. When offline, choose the offline schematic under "Basemap". For other map SDKs, see [Integrating Third-Party Maps](map.md#integrating-third-party-maps).
- Demonstrates `encode` / `decode` mapping for array-valued sliders, `geocode` service scheduling, `action` instance routing, and one-click toolbar hot-swapping of the slider library (`Reka UI ⇄ Element Plus`, calling `runtime.replaceComponents()` without losing shared state).

## Chat Model Integration: Local Proxy vs. Browser BYOK

All three UI library Playgrounds share [playground/shared/prompt.ts](../../playground/shared/prompt.ts) to build the system prompt and component contract JSON:

1. **Local Proxy (recommended for local development)**: Copy [.env.example](../../.env.example) at the repository root to `.env.local`, fill in `OPENAI_BASE_URL`, `OPENAI_MODEL`, and `OPENAI_API_KEY`, and restart `pnpm dev`. Keys are read only on the Vite dev server and are never sent to the browser.
   ```dotenv
   OPENAI_BASE_URL=http://127.0.0.1:8000/v1
   OPENAI_MODEL=your-local-model
   OPENAI_API_KEY=
   ```
2. **Browser BYOK (for static deployments)**: When no local proxy is detected, the chat page displays a credentials form supporting any browser-CORS-enabled OpenAI-compatible endpoint (with quick presets for OpenAI, DeepSeek, OpenRouter, and local Ollama). Keys are kept in memory by default and at most stored in `sessionStorage` if checked (cleared automatically when the tab closes); requests go directly from the browser to the user-specified URL.

## Inspecting the Actual Prompt & Component Contracts

- Click "Component Contracts" in the toolbar of any UI library Playground to inspect the strict JSON Schema output by `runtime.generatePrompt()` for the active format.
- In chat mode, each assistant turn provides an "Actual Prompt" and "MDX / MDC Source" inspection drawer with one-click copying of the full `messages` JSON.

## Verification

```sh
pnpm run check
pnpm run test:browser
pnpm run build
pnpm run build:playground
```

`pnpm run build` builds static assets to `dist/` for Cloudflare Workers via `wrangler.jsonc`, while `pnpm run build:playground` builds local preview output.
