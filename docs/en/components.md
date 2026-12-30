# Component Registration, Contracts & UI Library Integration

[Quick Start](getting-started.md) · [Streaming & Fault Tolerance](streaming.md) · [Actions, Services & LLM Integration](actions-services.md) · [Official Kits](kits.md) · [API Reference](api.md)

`intelligent-md` maps declarative tags in a document to real host components through a `components` registry. Native HTML tags, third-party UI libraries (such as Element Plus, Reka UI, AstraFoundry, Radix, and Ant Design), and custom composite views all integrate through the same contract system.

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
  component: unknown                         // View component, native tag name, or null
  contract?: Omit<ComponentContract, 'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'>
  props?: Record<string, string>             // Logical prop name -> target component prop name
  events?: Record<string, string>            // Logical event name -> target component event/callback name
  encode?: Record<string, (v: unknown) => unknown> // Logical value -> target component input value
  decode?: Record<string, (v: unknown) => unknown> // Target component event payload -> logical event value
  preview?: PreviewConfig | false            // Streaming preview policy (defaults to true for components without external side effects)
  skeleton?: boolean | Component             // Pending placeholder skeleton (false disables renderer-level default skeleton)
  fallback?: string | ((props: Readonly<Record<string, Json>>, content: string) => string)
  actions?: Record<string, Shape>            // Declares actions and argument schemas accepted by the instance
  services?: readonly string[]               // Declares service names the component is allowed to call
  requires?: {                               // Declares service permissions required by props or actions
    props?: Record<string, readonly string[]>
    actions?: Record<string, readonly string[]>
  }
}
```

> [!IMPORTANT] Reserved Name Rules
> `id`, `bind`, `action`, and `args` are reserved by the runtime and cannot be used as field names in `contract.props`. Writing native HTML reserved tag names (such as `<textarea>`) in a document causes the Markdown scanner to treat them as raw HTML; use prefixed component names instead (such as `AstraTextarea` or `ElInput`).

---

## 3. Defining `contract` and the `Shape` Type System

`contract` is a pure JSON structure that drives parse validation, state boundary checks, and `generatePrompt()` export simultaneously:

```ts
const ProgressRegistration: Registration = {
  component: MyProgress,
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
| `'inline'` | Single-paragraph inline copy (e.g., buttons, badges, checkboxes, tooltips) | Allows only single-paragraph inline text, emphasis, inline code, inline math, and line breaks; embedded links and nested controls are downgraded to plain text |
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

## 3.5 Compile-Time Contract Generation (`@intelligent-md/compiler`)

If you prefer not to hand-write `contract` for every custom or third-party component, you can enable the compile-time extraction plugin `@intelligent-md/compiler/vite`. During build and dev compilation, the plugin statically scans `createIntelligentMD({ components })` and `replaceComponents(...)`, and for any component **without a `contract` that is not a built-in standard or layout tag**, automatically injects a pure JSON contract derived from its TypeScript types and slot declarations (updating via HMR when component sources change):

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { intelligentMDContracts } from '@intelligent-md/compiler/vite'

export default defineConfig({
  plugins: [
    intelligentMDContracts({
      onUnavailable: 'warn' // 'warn' | 'error' | 'silent'
    })
  ]
})
```

Once enabled, you can omit `contract` directly:

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import MetricCard from './MetricCard.vue'
import { TagPill } from './TagPill.tsx'

export const runtime = createIntelligentMD({
  components: { MetricCard, TagPill }
})
```

### Supported Extraction Rules
- **Vue 3 SFCs (`.vue`)**: Supports `defineProps<T>()`, `withDefaults(...)`, destructured defaults, `defineSlots<T>()`, `defineEmits<T>()`, `defineModel<T>()`, `<slot>` scanning in `<template>` inside `<script setup lang="ts">`, as well as `defineComponent(...)` in `<script lang="ts">`.
- **Vue `.ts` / `.d.ts` components**: Supports `defineComponent(...)`, Element Plus, and Reka UI (including Volar generic `.d.ts` files), automatically filtering Vue internal props (`class` / `style` / `key` / `ref` / `onVnode*`).
- **React `.tsx` / `.d.ts` components**: Supports function components, `forwardRef`, `memo`, and class components; infers `content` from the `children` type (plain string/number -> `'inline'`, other non-empty elements -> `'blocks'`, no `children` or void HTML elements -> `'none'`), and automatically filters inherited `@types/react` / DOM props.
- **Supplementary JSDoc annotations**:
  - Component-level: `@imd-content none | inline | blocks` explicitly overrides the content boundary; summary text is automatically populated into `contract.description`.
  - Prop-level: `@imd-integer`, `@imd-min <n>`, `@imd-max <n>`, `@imd-min-length <n>`, `@imd-max-length <n>`, `@imd-ignore`.

### Diagnostics for Unavailable or Partial Contracts
- **Running without the compiler plugin**: `createIntelligentMD` throws `ContractError` at runtime, clearly instructing you to provide an explicit `contract` or enable `@intelligent-md/compiler/vite`.
- **Unable to statically analyze at compile time**: When encountering `component: null`, native HTML tags (e.g., `'div'`), untyped JS components (`any`/`unknown`), computed property keys, unverifiable `...spread` properties, dynamic `components` variables, or unsupported SFC syntax (such as `<script src="...">`), the plugin emits diagnostics with file, line, and column info (`CONTRACT_UNAVAILABLE` / `SPREAD_UNAVAILABLE` / `DYNAMIC_KEY_UNAVAILABLE` / `SFC_UNAVAILABLE`) according to `onUnavailable` (defaults to `'warn'`; can be set to `'error'` in CI).
- **Partially inexpressible metadata**: Skipping runtime-reserved names (`id`/`bind`/`action`/`args` -> `RESERVED_PROP_SKIPPED`), non-JSON prop types (`UNSUPPORTED_PROP_TYPE`), named slots (`NAMED_SLOTS_IGNORED`), indeterminate slots (`SLOTS_INDETERMINATE`, falling back to `defaultContent`), non-JSON event payloads (`EVENT_NOT_SERIALIZABLE`), or untyped `encode`/`decode` functions (`CONVERTER_UNTYPED`) emits the corresponding diagnostic (partial warnings can be disabled with `warnPartial: false`).

---

## 4. Adapting Third-Party UI Libraries (Prop Mapping & Converters)

When a target UI library's prop names, event names, or value formats differ from the document contract, you don't need wrapper components—map them directly via `props`, `events`, `encode`, and `decode`.

### Vue 3 Example (Reka UI Array Slider & Element Plus Slider)

```ts
import { ElSlider } from 'element-plus'

// Element Plus: v-model uses modelValue / update:modelValue
const elementSlider = {
  component: ElSlider,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' }
}

// Reka UI: single-thumb slider uses a [number] array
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
```

### React Example (Base UI / `@astrafoundry/design` and Native `<input>`)

`@intelligent-md/react` supports both logical event names (`click`, `valueChange`) and React callback names (`onClick`, `onValueChange`) in `events` mappings. Any unmapped logical event `foo` is automatically converted to `onFoo`:

```tsx
import type { ChangeEvent } from 'react'
import { Button, Input, Slider } from '@astrafoundry/design/ui'

const components = {
  Button: { component: Button, events: { press: 'onClick' } },
  Slider: {
    component: Slider,
    props: { label: 'aria-label' },
    events: { change: 'onValueChange' },
    decode: { change: (val: unknown) => Array.isArray(val) ? val[0] : val }
  },
  Input: {
    component: Input,
    contract: {
      content: 'none',
      props: {
        value: { type: 'string', default: '' },
        label: { type: 'string' },
        placeholder: { type: 'string' }
      },
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'string' } }
    },
    props: { label: 'aria-label' },
    events: { change: 'onChange' },
    decode: { change: (e: ChangeEvent<HTMLInputElement>) => e.target.value }
  }
}
```

> [!WARNING]
> Any exception thrown by `encode` triggers local fallback and reports `INVALID_CONVERSION` (recoverable via "Retry"). An exception thrown by `decode` ignores that event and reports `INVALID_CONVERSION`, which clears automatically when a valid event is subsequently received.

---

## 5. Built-in Layouts (`layouts`)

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

## 6. Custom Views & `useComponents`

Complex views (such as a function plot with parameter sliders, or a map with a status bar and retry button) can reuse the host's controls and built-in layouts without exposing internal helper controls to LLM prompts.

### Component Resolution Priority
1. Explicit per-call overrides passed to `useComponents(overrides)`
2. Private UI components passed via `<IntelligentMarkdown ui={ui} />` (Vue: `:ui="ui"`) (**never enter the document contract or `generatePrompt()`**)
3. The `createIntelligentMD({ components })` registry and enabled built-in layouts

### React Custom View Example

```tsx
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

### Vue 3 Custom View Example

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useComponents } from '@intelligent-md/vue'

defineProps<{ sample: string }>()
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

The host passes private `ui` at render time (for example, `ui = { Text: 'span' }`):
- In React: `<IntelligentMarkdown session={session} ui={ui} />`
- In Vue: `<IntelligentMarkdown :session="session" :ui="ui" />`

Wrapped controls destructured from `useComponents()` automatically reuse `props` / `events` / `encode` / `decode` mappings from their registrations, seamlessly switch to new implementations after a host hot-swap, and discard stale callbacks from previous implementations.

---

## 7. Hot-Swapping Libraries at Runtime (`replaceComponents`)

Calling `runtime.replaceComponents(nextComponents)` hot-swaps any component implementation while preserving the document tree, shared state, other unchanged component instances, and current keyboard focus:

```ts
runtime.replaceComponents({
  ...baseComponents,
  Slider: nextSliderRegistration
})
```

Constraints:
- You must pass the **complete component map**, and the set of component names and each component's logical `contract` must remain identical (otherwise the call fails atomically with `ContractError` and leaves the previous map intact).
- You may change `component`, `props`, `events`, `encode`, `decode`, `fallback`, and `skeleton`.
- Unchanged registrations retain their original references and versions, so corresponding components (such as maps or charts) are not unmounted and recreated; replaced components attempt to restore prior focus after updating.

---

## 8. Fallback Rendering (`fallback`) & Localized Messages (`messages`)

- **Component-level fallback**: When a component is registered as `component: null` (to recognize tags in historical documents without providing a view) or fails to render, the registration's `fallback` (a string or `(props, content) => string` function) is called first:

```ts
Weather: {
  component: null,
  contract: { content: 'none', props: { city: { type: 'string' } } },
  fallback: props => typeof props.city === 'string' ? `Weather: ${props.city}` : 'Weather unavailable'
}
```

- **Renderer message overrides**: `<IntelligentMarkdown>` accepts an optional `messages` prop (English by default), supporting strings or `(name: string) => string` functions:

```ts
const messages = {
  componentUnavailable: (name: string) => `${name} is temporarily unavailable`,
  controlUnavailable: (name: string) => `${name} failed to render`,
  retry: 'Retry',
  loading: (name: string) => `Loading ${name}…`
}
```
