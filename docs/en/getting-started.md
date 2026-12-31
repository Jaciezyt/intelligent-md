# Getting Started

[Project Home](../../README.md) · [UI Presets](presets.md) · [Components & UI Libraries](components.md) · [Markdown Dialects](markdown.md) · [Streaming & Fault Tolerance](streaming.md) · [Actions, Services & Model Integration](actions-services.md) · [Function Plot Kit](function-plot.md) · [Map Kit](map.md) · [API Reference](api.md)

`intelligent-md` safely parses, validates, and renders streaming Markdown and declarative components (an MDX / MDC subset) into interactive **Vue 3** or **React 18 / 19** pages.

The parser never compiles documents, executes arbitrary JavaScript, or injects raw HTML. The model only outputs tags and literal props according to the component contract JSON exported by the runtime, leaving the host in full control of UI library implementations, state bindings, and external service permissions.

---

## 1. Package Architecture & Selection

| Package | Path | Responsibility | Dependencies |
| --- | --- | --- | --- |
| `@intelligent-md/core` | `packages/core` | Contract types, semantic tree, diagnostic types, and JSON Schema validation | Framework-agnostic, zero DOM dependencies |
| `@intelligent-md/parser` | `packages/parser` | Incremental Markdown / MDX / MDC parser, streaming preview, and fault-tolerant recovery | `core`, `mdast-util-from-markdown` |
| `@intelligent-md/runtime` | `packages/runtime` | Component registration, session management, shared state, action routing, service scheduling, and Prompt export | `core`, `parser` |
| `@intelligent-md/compiler` | `packages/compiler` | Compile-time automatic contract extraction and Vite plugin (`@intelligent-md/compiler/vite`) | `core`, `runtime`, `typescript` |
| `@intelligent-md/vue` | `packages/vue` | Vue 3 renderer, built-in layouts, KaTeX math, error isolation, and hooks | `core`, `runtime`, `vue >= 3.5` |
| `@intelligent-md/react` | `packages/react` | React 18/19 renderer, built-in layouts, KaTeX math, error isolation, and hooks | `core`, `runtime`, `react >= 18.3` |
| `@intelligent-md/preset-astra` / `@intelligent-md/preset-ant-design` / `@intelligent-md/preset-element-plus` / `@intelligent-md/preset-nuxt-ui` | `presets/*` | Official UI presets (one-line contracts, skeletons, and styles for AstraFoundry, Ant Design, Element Plus, and Nuxt UI) | `core`, `runtime`, target framework and UI library, plus `shiki` and `motion` for Astra |
| `@intelligent-md/map` | `kits/map` | Optional map kit (contracts, Vue / React views, [Google, Mapbox, OSM, AMap, and Apple Maps adapters](map.md#integrating-third-party-maps)) | `core` (optional peers `vue` / `react` / `leaflet`) |
| `@intelligent-md/function-plot` | `kits/function-plot` | Optional general-purpose function plot kit (safe expression engine, sampling, and pure SVG interactive canvas) | `core` (optional peers `vue` / `react`) |

> [!NOTE]
> This repository is currently a private pnpm workspace whose package entry points resolve directly to TypeScript source files (`packages/react` and `packages/vue` can both be loaded directly in Node 22+ and Vite without JSX precompilation).

Minimal dependency combinations:
- **Vue 3 app**: `@intelligent-md/runtime` + `@intelligent-md/vue` (optionally paired with `@intelligent-md/preset-element-plus` or `@intelligent-md/preset-nuxt-ui`)
- **React 18 / 19 app**: `@intelligent-md/runtime` + `@intelligent-md/react` (optionally paired with `@intelligent-md/preset-astra` or `@intelligent-md/preset-ant-design`)
- **Server-side / headless validation & Prompt export**: `@intelligent-md/runtime` (or just `@intelligent-md/core` + `@intelligent-md/parser`)

---

## 2. Vue 3 Quick Integration

### Recommended: Official UI Preset (`presetElementPlus`)

```ts
import { createApp, defineComponent, h, onBeforeUnmount } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [presetElementPlus()]
})

const App = defineComponent({
  setup() {
    const session = runtime.open({
      documentId: 'demo',
      format: 'mdx',
      initialState: { zoom: 8 }
    })
    session.append('## Hangzhou Day Trip\n\n<Slider label="Zoom" bind="zoom" max={18} />')
    session.finish()
    onBeforeUnmount(() => session.dispose())
    return () => h(IntelligentMarkdown, { session })
  }
})

createApp(App).mount('#app')
```

### Registering Bare Custom Components

To wire your own components directly without a preset, pass native tags or Vue components to `components` (see [Components & UI Libraries](components.md) for full contracts):

```ts
const AppSlider = defineComponent({
  props: { value: Number, label: String, min: Number, max: Number, step: Number },
  emits: ['change'],
  setup(props, { emit }) {
    return () => h('input', {
      type: 'range', 'aria-label': props.label, value: props.value,
      min: props.min, max: props.max, step: props.step,
      onInput: (e: Event) => emit('change', (e.target as HTMLInputElement).valueAsNumber)
    })
  }
})

const runtime = createIntelligentMD({
  components: {
    Card: 'section',
    Button: { component: 'button', events: { press: 'click' } },
    Slider: AppSlider
  }
})
```

---

## 3. React 18 / 19 Quick Integration

### Recommended: Official UI Preset (`presetAstra`)

```tsx
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createIntelligentMD, type Session } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [presetAstra()]
})

function Reader({ source }: { source: string }) {
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const next = runtime.open({
      documentId: 'demo',
      format: 'mdx',
      initialState: { zoom: 8 }
    })
    next.append(source)
    next.finish()
    setSession(next)
    return () => next.dispose()
  }, [source])

  return session ? <IntelligentMarkdown session={session} /> : null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Reader source={'## Hangzhou Day Trip\n\n<Slider label="Zoom" bind="zoom" max={18} />'} />
  </StrictMode>
)
```

### Registering Bare Custom Components

You can also register custom components directly or combine them with presets:

```tsx
function AppSlider({ value = 0, label, min = 0, max = 100, step = 1, onChange }: {
  value?: number; label?: string; min?: number; max?: number; step?: number; onChange?: (n: number) => void
}) {
  return <input type="range" aria-label={label} value={value} min={min} max={max} step={step}
    onChange={e => onChange?.(e.currentTarget.valueAsNumber)} />
}

const runtime = createIntelligentMD({
  components: {
    Card: 'section',
    Button: { component: 'button', events: { press: 'onClick' } },
    Slider: AppSlider
  }
})
```

> [!TIP] React `<StrictMode>` & Vite Notes
> - `@intelligent-md/react` is fully compatible with React 19 `<StrictMode>`. Create the session inside `useEffect` and call `dispose()` in the cleanup function—never reuse a `Session` after it has been disposed.
> - If your Vite project uses the automatic JSX runtime (without manually calling `import React`), make sure `tsconfig.json` has `"jsx": "react-jsx"`, or enable `esbuild: { jsx: 'automatic' }` / `@vitejs/plugin-react` in `vite.config.ts`.

---

## 4. Switching Between MDX and MDC

The host explicitly chooses `'mdx'` or `'mdc'` in `runtime.open({ format })` and `runtime.generatePrompt({ format })`. Both formats share the exact same component registry, validation rules, and semantic tree:

```mdx live title="MDX Live Demo"
<Card title="Itinerary Zoom (MDX)">
<ProgressBar label="Zoom level" bind="zoom" value={45} />
<Slider label="Zoom" bind="zoom" min={0} max={100} />
<Button bind="zoom" target={100} variant="primary">Set Max</Button>
</Card>
```

Equivalent MDC (just as interactive and streamable):

```mdc live title="MDC Live Demo"
::card{title="Itinerary Zoom (MDC)"}
:::progress-bar{label="Zoom level" bind="zoom" :value="45"}
:::
:::slider{label="Zoom" bind="zoom" :min="0" :max="100"}
:::
:::button{bind="zoom" :target="100" variant="primary"}
Set Max
:::
::
```

> To demonstrate state binding here, the docs sandbox registers a custom numeric-target `Button` (`target` + `bind`), whereas the default `Button` in presets emits `press` for `action` routing.

Quick reference for differences:
- **Tag names**: MDX uses PascalCase (e.g., `<Card>`; built-in layouts also accept lowercase aliases like `<stack>`); MDC uses kebab-case (e.g., `::card`), adding one colon for each additional nesting level (`::` → `:::` → `::::`).
- **Typed props**: Strings are written identically on both sides (`label="Zoom"`); numbers, booleans, arrays, and objects use curly braces in MDX (`max={18}`, `items={[{"a":1}]}`) and a colon prefix in MDC (`:max="18"`, `:items='[{"a":1}]'`).

See [COMPATIBILITY.md](COMPATIBILITY.md) for the complete syntax boundaries and support matrix.

---

## 5. Streaming Input & Session Lifecycle

Each document being generated (for example, each turn in a conversation) should have its own `Session`:

```ts
const session = runtime.open({
  documentId: 'turn-1',
  format: 'mdx',
  initialState: { zoom: 8 },
  recoverDisplayProps: true // Recommended when streaming live LLM output
})

const decoder = new TextDecoder()
for await (const bytes of byteStream) {
  // Pass only the newly arrived incremental chunk; do not re-pass the accumulated full text
  session.append(decoder.decode(bytes, { stream: true }))
}
const tail = decoder.decode()
if (tail) session.append(tail)

// End input: mounted components remain interactive
session.finish()
```

Lifecycle essentials:
1. **Microtask batching**: Consecutive `session.append(chunk)` calls are automatically coalesced and committed in a microtask; call `session.flush()` during single-step debugging or tests to commit synchronously.
2. **Finishing input does not destroy the session**: `session.finish()` only marks the end of the document stream and performs final recovery on unclosed nodes; sliders, forms, charts, and maps on the page stay interactive.
3. **The host owns disposal**: Renderers never dispose an externally provided `session`. When unmounting components, switching documents, or clearing a conversation, the creator must call `session.dispose()` to cancel in-flight service requests and release instance context.
4. **Editing an existing document**: Streaming sessions are append-only. If a user edits the middle of the source in an editor, close the old session and open a new one via `runtime.open(...)` (you can pass the validated `state` from the previous snapshot as `initialState`).

---

## 6. Math Formula Styling

Inline math uses `$...$` (no whitespace right inside the delimiters, single-line), and block math uses single-line `$$...$$` or a multi-line block wrapped by `$$` on its own leading and trailing lines.

Simply import the local KaTeX stylesheet from your renderer at the app entry point (no external CDN required):

```ts
// Vue 3
import '@intelligent-md/vue/math.css'

// React
import '@intelligent-md/react/math.css'
```

KaTeX is dynamically imported on demand. If a formula has syntax errors, exceeds the length limit (> 8192 characters), or fails to load, only that formula falls back to raw plain text while surrounding prose and components stay unaffected. If string props on custom components contain inline math, render them with `mathText(text)` or `MathFormula` exported by the renderer.
