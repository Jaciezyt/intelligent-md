# Component Registration, Contracts & UI Library Integration

[Quick Start](getting-started.md) · [UI Presets](presets.md) · [Compiler](compiler.md) · [Layouts & Markdown](markdown.md) · [Streaming & Fault Tolerance](streaming.md) · [API Reference](api.md)

`intelligent-md` maps declarative tags in a document to real host components through a `components` registry. Native HTML tags, third-party UI libraries (such as Element Plus, Reka UI, AstraFoundry, Radix, and Ant Design), and custom composite views all integrate through the same contract system.

> [!TIP]
> Built-in responsive layouts (`layouts`) and native Markdown element routing (`markdown`) are documented in [Built-in Layouts, Markdown Dialects & Element Routing](markdown.md).

---

## 1. Standard Built-in Contracts

The following three common tags already include built-in logical contracts. The host only needs to supply the view (and any necessary prop/event mappings) without rewriting `contract`:

| Tag | `content` | `model` | Built-in `props` & Defaults | Built-in `events` |
| --- | --- | --- | --- | --- |
| `Card` | `'blocks'` | None | `title?: string` | None |
| `Button` | `'inline'` | None | None | `press: {}` |
| `Slider` | `'none'` | `{ prop: 'value', event: 'change' }` | `value=0`, `label?`, `min=0`, `max=100`, `step=1` | `change: number` |

> [!NOTE]
> If an explicit `contract` is provided, the custom contract takes precedence and completely overrides the built-in contract.

---

## 2. Full `Registration` Structure

Each entry passed to `createIntelligentMD({ components })` can be either:
- **Shorthand**: a component object/function directly, a native tag name (e.g., `'div'`, `'button'`), or `null` (to recognize the syntax and render via fallback).
- **Full object (`Registration`)**:

```ts
type Registration = {
  component: unknown // View component, native tag name, or null
  contract?: Omit<ComponentContract, 'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'>
  props?: Record<string, string>                  // Logical prop name -> target component prop name
  events?: Record<string, string>                 // Logical event name -> target component event/callback name
  encode?: Record<string, (v: unknown) => unknown> // Logical value -> target component input value
  decode?: Record<string, (v: unknown) => unknown> // Target component event payload -> logical event value
  preview?: PreviewConfig | false                 // Streaming preview policy (defaults to true without external side effects)
  skeleton?: boolean | Component                  // Pending placeholder skeleton (false disables default skeleton)
  fallback?: string | ((props: Readonly<Record<string, Json>>, content: string) => string)
  actions?: Record<string, Shape>                 // Actions and argument schemas accepted by the instance
  services?: readonly string[]                    // Service names the component may call
  requires?: { props?: Record<string, readonly string[]>; actions?: Record<string, readonly string[]> }
}
```

> [!IMPORTANT] Reserved Name Rules
> `id`, `bind`, `action`, and `args` are reserved by the runtime and cannot be used as field names in `contract.props`. Writing native HTML reserved tag names (such as `<input>`, `<textarea>`, or `<progress>`) in a document causes the Markdown scanner to treat them as raw HTML; use semantic component names instead (such as `TextField` or `ProgressBar`).

---

## 3. Defining `contract` and the `Shape` Type System

`contract` is a pure JSON structure that drives parse validation, state boundary checks, and `generatePrompt()` export simultaneously. To extract contracts automatically from TypeScript types, enable [Compile-Time Contract Extraction (Compiler)](compiler.md):

```ts
const ProgressBarRegistration: Registration = {
  component: MyProgressBar,
  contract: {
    content: 'none', // 'none' | 'inline' | 'blocks'
    props: {
      label: { type: 'string', maxLength: 80 },
      value: { type: 'number', min: 0, max: 100, default: 0 },
      tone: { type: 'enum', values: ['neutral', 'success', 'danger', 'info'], default: 'info' }
    },
    model: { prop: 'value', event: 'change' },
    events: { change: { type: 'number', min: 0, max: 100 } }
  }
}
```

### `content` Boundaries

| Value | Meaning | Renderer Guarantee |
| --- | --- | --- |
| `'none'` | Leaf component; accepts no child content | Passing child content reports `INVALID_CONTENT`; no default slot / `children` is passed |
| `'inline'` | Single-paragraph inline copy (e.g., buttons, badges, checkboxes) | Allows only single-paragraph inline text, emphasis, inline code, inline math, and line breaks; embedded links and nested controls are downgraded to plain text |
| `'blocks'` | Block container (e.g., cards, layouts, accordions) | Recursively renders headings, paragraphs, lists, code blocks, math, and valid child components |

### Supported `Shape` Types

All types support the optional common fields `required?: boolean`, `nullable?: boolean`, and `default?: Json`.

| `type` | Type-Specific Constraint Fields | Notes |
| --- | --- | --- |
| `'string'` | `minLength?`, `maxLength?` | UTF-16 length constraints |
| `'number'` | `min?`, `max?` | Accepts finite numbers only (rejects `NaN` / `Infinity`) |
| `'integer'` | `min?`, `max?` | Accepts safe integers only |
| `'boolean'` | None | Boolean value |
| `'enum'` | `values: readonly (string \| number \| boolean)[]` | Allowlist of enum literals |
| `'array'` | `items: Shape`, `minLength?`, `maxLength?` | Recursively validates item types (bounded maximum nesting depth) |
| `'object'` | `fields: Record<string, Shape>` | Strictly validates declared fields and rejects undeclared extra keys |

---

## 4. Adapting Third-Party UI Libraries (Prop Mapping & Converters)

When a target UI library's prop names, event names, or value formats differ from the document contract, map them directly via `props`, `events`, `encode`, and `decode` without wrapper components (common libraries are also available pre-wrapped in the [Official Presets](presets.md)).

### Adapter Examples (Vue 3 Reka Slider & React `TextField`)

`@intelligent-md/react` supports both logical event names and React callback names in `events` mappings (unmapped logical event `foo` automatically maps to `onFoo`):

```ts
// Vue 3: Reka UI single-thumb slider uses a [number] array
const rekaSlider = {
  component: RekaSliderRoot,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change: (arr: unknown) => {
      if (!Array.isArray(arr) || arr.length !== 1 || typeof arr[0] !== 'number') {
        throw new TypeError('expected single-number tuple')
      }
      return arr[0]
    }
  }
}

// React: adapt @astrafoundry/design Input as TextField
const TextField = {
  component: Input,
  contract: {
    content: 'none',
    props: { value: { type: 'string', default: '' }, label: { type: 'string' }, placeholder: { type: 'string' } },
    model: { prop: 'value', event: 'change' },
    events: { change: { type: 'string' } }
  },
  props: { label: 'aria-label' },
  events: { change: 'onChange' },
  decode: { change: (e: ChangeEvent<HTMLInputElement>) => e.target.value }
}
```

> [!WARNING]
> Any exception thrown by `encode` triggers local fallback and reports `INVALID_CONVERSION` (recoverable via "Retry"). An exception thrown by `decode` ignores that event and reports `INVALID_CONVERSION`, which clears automatically when a valid event is subsequently received.

---

## 5. Custom Views & `useComponents`

Complex views can reuse the host's controls and built-in layouts without exposing internal helper controls to LLMs. Resolution priority: (1) explicit `useComponents(overrides)` -> (2) private `<IntelligentMarkdown ui={ui} />` (Vue: `:ui="ui"`) controls (**never enter the document contract or `generatePrompt()`**) -> (3) `createIntelligentMD({ components })` and enabled built-in layouts.

### React / Vue Examples

```tsx
// React (@intelligent-md/react)
import { useState } from 'react'
import { useComponents } from '@intelligent-md/react'

export function TypeSample({ sample }: { sample: string }) {
  const { Stack, Row, Text, Slider, Button } = useComponents()
  const [size, setSize] = useState(16)
  return (
    <Stack gap="sm">
      <Text style={{ fontSize: size + 'px' }}>{sample}</Text>
      <Row justify="between">
        <Slider value={size} onChange={v => setSize(v as number)} label="Font size" min={12} max={32} step={1} />
        <Button onPress={() => setSize(16)}>Reset</Button>
      </Row>
    </Stack>
  )
}
```

```vue
<!-- Vue 3 (@intelligent-md/vue) -->
<script setup lang="ts">
import { ref } from 'vue'
import { useComponents } from '@intelligent-md/vue'
const { sample } = defineProps<{ sample: string }>()
const { Stack, Row, Text, Slider, Button } = useComponents()
const size = ref(16)
</script>
<template>
  <Stack gap="sm">
    <Text :style="{ fontSize: size + 'px' }">{{ sample }}</Text>
    <Row justify="between">
      <Slider v-model="size" label="Font size" :min="12" :max="32" :step="1" />
      <Button @press="size = 16">Reset</Button>
    </Row>
  </Stack>
</template>
```

---

## 6. Hot-Swapping Libraries at Runtime (`replaceComponents`)

Calling `runtime.replaceComponents(nextComponents)` hot-swaps any component implementation while preserving the document tree, shared state, unchanged component instances, and current keyboard focus:

```ts
runtime.replaceComponents({
  ...baseComponents,
  Slider: nextSliderRegistration
})
```

- You must pass the **complete component map**, and the set of component names and each component's logical `contract` must remain identical (otherwise the call fails atomically with `ContractError`, leaving the previous map intact).
- You may change `component`, `props`, `events`, `encode`, `decode`, `fallback`, and `skeleton`; unchanged entries keep their original references without unmounting, and replaced components attempt to restore prior focus after updating.

---

## 7. Fallback Rendering (`fallback`) & Localized Messages (`messages`)

- **Component-level fallback**: When a component is registered as `component: null` or fails to render, the registration's `fallback` (a string or `(props, content) => string` function) is called first:

```ts
Weather: {
  component: null,
  contract: { content: 'none', props: { city: { type: 'string' } } },
  fallback: props => typeof props.city === 'string' ? `Weather: ${props.city}` : 'Weather unavailable'
}
```

- **Renderer message overrides**: `<IntelligentMarkdown>` accepts an optional `messages` prop (English by default), supporting strings or `(name: string) => string` functions for `componentUnavailable`, `controlUnavailable`, `retry`, and `loading`.
