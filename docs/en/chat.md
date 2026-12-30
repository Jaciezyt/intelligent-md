# Playground Landing Site & Multi-Turn Chat Debugging

[Project Home](../../README.md) · [Landing Site](../../playground/site/main.tsx) · [Element Plus](../../playground/element/main.ts) · [AstraFoundry](../../playground/astra/main.tsx) · [Server Proxy](../../playground/shared/server.ts)

Both playgrounds enable `optional: true` and `layouts: true` on their [official presets](presets.md) and add `FunctionPlot`, aligning bilingual UI (`zh` / `en`), light/dark themes, dual-format streaming replay, AI chat (local proxy / BYOK), and blog export. The React demo also includes a `SetValueButton` for its reading plan and a playground-local native `<img>` fallback.

## Launch Modes & Model Chat Modes

Run `pnpm install --frozen-lockfile` at the workspace root, then choose a launch mode:

| Launch Mode | Chat Data Source | Connects to External Models? |
| --- | --- | --- |
| `pnpm dev:chat` | An HTTP-compatible endpoint on a temporary loopback port returning preset SSE streams by topic, labeled "Local Mock" | No; external model configuration is ignored |
| `pnpm dev` (with `.env.local` configured) | Requests the configured model via Vite's local dev proxy `/api/chat` (API key never enters the browser) | Calls the configured endpoint after clicking Send |
| `pnpm dev` (no model configured) or static build `pnpm preview` | 1. Both UI library demos support local editing and streaming replay<br>2. When switching to "Model Chat", you can enter your own OpenAI-compatible API credentials (BYOK) and connect directly from the browser | Connects directly to the target URL only when the user fills in credentials and sends |

## Landing Site (`/`)

Visit the root path `/` to open the landing site ([playground/site/main.tsx](../../playground/site/main.tsx)), built with `@astrafoundry/design`, featuring:

- **Interactive Live Preview Stage**: Switch between "Interactive Function Plot", "Two-Way State Sync", and "Partial Fault Recovery" as well as `MDX / MDC`, edit the source directly, or replay streaming output.
- **Two Ready-to-Use UI Library Cards**: Jump directly into the editor mode or chat mode for Element Plus or AstraFoundry.
- **Core Capabilities, Quick Integration Snippets & Package Table**: Includes one-click code copy and light/dark theme switching.

## Online Docs Hub (`?docs`)

Visit `?docs` or `?docs=<slug>` (such as `?docs=components`, `?docs=api`, or `?docs=streaming#4-display-prop-recovery-recoverdisplayprops`) to open the online docs hub. Rendered directly by `@intelligent-md/react` across bilingual English & Chinese documentation (switching via `?lang=en` / `?lang=zh` across `README.md`, `docs/*.md`, `docs/en/*.md`, `COMPATIBILITY.md`, and `docs/examples/`), it supports inline interactive `mdx live` / `mdc live` sandboxes, Markdown callout dialects, `⌘K` full-text search, a right-hand table of contents, seamless in-app relative links and anchor jumps, an example source drawer, and light/dark theme switching.

## Element Plus Playground (`?element`)

[Element Plus Playground](../../playground/element/main.ts) is built purely from `@intelligent-md/preset-element-plus` (`optional: true`, `layouts: true`) and `@intelligent-md/function-plot`, with bilingual (`zh` / `en`) and light/dark theme switching, and includes 14 dual-format examples:

| Group | Examples | `example` URL Parameter |
| --- | --- | --- |
| Basic Examples | Reading Plan, Weekly Report, Hangzhou Itinerary, Experience Feedback | `reading`, `report`, `itinerary`, `feedback` |
| Chat Examples | Metric Cards, Aircraft Comparison, Terminal, Math Proof, Quadratic Plot, Function Comparison | `metrics`, `aircraft`, `terminal`, `proof`, `quadratic`, `functions` |
| Docs Examples | Streaming Itinerary, Built-in Layout, Partial Fault Tolerance, Blog Portability | `stream`, `layout`, `recovery`, `blog` |

Includes matched-height skeleton placeholders, partial-prop streaming previews, and interactive `FunctionPlot` curves.

## AstraFoundry Playground (`?astra`)

[AstraFoundry Playground](../../playground/astra/main.tsx) uses React 19, `@intelligent-md/preset-astra` (with `layouts: true` built-in responsive layouts), `@astrafoundry/design/ui`, and `@intelligent-md/function-plot/react`, with bilingual (`zh` / `en`) and light/dark theme switching plus playground-local native `<img>` fallback, and includes 13 editable examples:

- Interaction & layout: `reading`, `dashboard`, `feedback`, `tour`, `layout`, `stream`, `recovery`, `blog`
- Media galleries (native `<img>` fallback): `aircraft`, `terminal`, `proof`
- Parameterized general-purpose function plots: `quadratic`, `functions`

## Chat Model Integration: Local Proxy vs. Browser BYOK

Both UI library playgrounds share [playground/shared/prompt.ts](../../playground/shared/prompt.ts) to build the system prompt and component contract JSON:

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
