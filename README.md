![intelligent-md](docs/assets/logo.svg)

# intelligent-md

English | [简体中文](README.zh-CN.md)

Render streaming Markdown and declarative components (MDX / MDC subset) into **Vue 3** or **React 18 / 19** pages using your existing UI library. Controls stay interactive while the response is still streaming, and broken syntax or render errors stay isolated to the faulty node.

![intelligent-md streaming MDX preview](docs/assets/readme-hero.gif)

> Currently a private pnpm workspace (packages resolve directly to TypeScript source and are not yet published to npm).

## Highlights

- **Bring your own UI library** — Declarative prop/event contracts, official presets for [AstraFoundry](docs/en/presets.md) & [Ant Design](docs/en/presets.md) (React) and [Element Plus](docs/en/presets.md) & [Nuxt UI](docs/en/presets.md) (Vue 3), opt-in `/charts` extensions (ECharts, Ant Design Charts, TanStack Charts), plus [Function Plot](docs/en/function-plot.md) and [Map](docs/en/map.md) kits.
- **Streaming-first & fault-isolated** — Progressive `partial` previews, height-matched skeletons, and per-node error recovery without breaking surrounding prose.
- **Shared state & safe LLM prompts** — Two-way `bind` state sync, contract-validated actions/services, dual MDX / MDC support, and `generatePrompt()` JSON schemas.
- **Portable blog export** — Export interactive documents to standard MDX v2/v3 or `@nuxtjs/mdc` without rewriting syntax.

## Quick Example

```tsx
import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({ presets: [presetAstra()] })
const session = runtime.open({ format: 'mdx', documentId: 'tour' })
session.append('## Reading Plan\n\n<ProgressBar bind="p" label="Progress" value={65} />\n<Slider bind="p" label="Progress" />')
session.finish()

createRoot(document.querySelector('main')!).render(<IntelligentMarkdown session={session} />)
```

See [Getting Started](docs/en/getting-started.md) for Vue 3 (`presetElementPlus`), custom components, MDC (`format: 'mdc'`), package layout, and session cleanup (`session.dispose()`).

## Run Locally

Requires Node.js >= 22.18 and pnpm 11.8 (no API key needed):

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

- `/` — Landing page & live interactive stage
- `?docs` — Bilingual docs hub with inline live sandboxes
- `?astra` / `?element` / `?antd` / `?nuxt-ui` — Interactive UI library playgrounds for AstraFoundry, Element Plus, Ant Design, and Nuxt UI (append `&chat` for chat mode; see [Playground & Chat](docs/en/chat.md))
- `?charts` — Cross-engine Charts playground comparing Element Plus (ECharts), Ant Design Charts, and Nuxt UI (TanStack Charts) on the same MDX / MDC document

## Documentation

- **Start**: [Getting Started](docs/en/getting-started.md) · [Playground & Chat](docs/en/chat.md) · [API Reference](docs/en/api.md) · [Compatibility](docs/en/COMPATIBILITY.md)
- **Guides**: [UI Presets](docs/en/presets.md) · [Components](docs/en/components.md) · [Compiler](docs/en/compiler.md) · [Markdown & Layouts](docs/en/markdown.md) · [Streaming & Fault Tolerance](docs/en/streaming.md) · [State, Actions & Services](docs/en/actions-services.md) · [Blog Portability](docs/en/blog-portability.md)
- **Kits & Samples**: [Function Plot](docs/en/function-plot.md) · [Map](docs/en/map.md) · [Canonical Examples](docs/en/examples/README.md)

## Development

```sh
pnpm run check        # typecheck, lint, unit & jsdom tests
pnpm run test:browser # Playwright E2E (set CHROMIUM_PATH to skip browser install)
pnpm run build        # build static site to dist/
```
