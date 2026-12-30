# Compile-Time Contract Extraction (Compiler)

[Quick Start](getting-started.md) · [Components & UI Libraries](components.md) · [UI Presets](presets.md) · [API Reference](api.md)

If you prefer not to write `contract` by hand for every custom or third-party component, enable `@intelligent-md/compiler`. During compilation, it statically scans `createIntelligentMD({ components })` and `replaceComponents(...)`, and for any component **without an explicit `contract` that is not a built-in standard or layout tag**, automatically injects a pure JSON `contract` (plus inferred `events` mappings for `v-model` and controlled callbacks) derived from TypeScript types and slot declarations.

---

## 1. Vite Plugin (`intelligentMDContracts`)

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

Once enabled, omit `contract` directly in your registry (with automatic re-extraction and HMR updates when component source files change):

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import MetricCard from './MetricCard.vue'
import { TagPill } from './TagPill.tsx'

export const runtime = createIntelligentMD({
  components: { MetricCard, TagPill }
})
```

### All Options (`VitePluginOptions`)

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `tsconfig` | `string` | Auto-discovered | Explicit `tsconfig.json` path; discovered upward from `root` when omitted |
| `root` | `string` | `config.root` / `process.cwd()` | Project root for `tsconfig.json` lookup and relative path resolution |
| `onUnavailable` | `'warn' \| 'error' \| 'silent'` | `'warn'` | Behavior when a component without `contract` cannot be statically analyzed (use `'error'` in CI) |
| `defaultContent` | `'none' \| 'inline' \| 'blocks'` | `'none'` | Fallback `content` when slot/children usage cannot be statically proven |
| `includeDescription` | `boolean` | `true` | Populate `contract.description` from the component JSDoc summary |
| `warnPartial` | `boolean` | `true` | Emit warnings for skipped props, named slots, or indeterminate slots |
| `onDiagnostic` | `(d: ExtractDiagnostic) => void` | None | Callback invoked for every diagnostic emitted during analysis |
| `include` | `readonly (string \| RegExp)[]` | None | Only inspect files matching at least one pattern |
| `exclude` | `readonly (string \| RegExp)[]` | None | Skip files matching any pattern |

---

## 2. Supported Extraction Rules

- **Vue 3 SFCs (`.vue`)**: Supports `defineProps<T>()`, `withDefaults(...)`, destructured defaults, `defineSlots<T>()`, `defineEmits<T>()`, `defineModel<T>()`, `<slot>` scanning in `<template>` inside `<script setup lang="ts">`, and `defineComponent(...)` in `<script lang="ts">`.
- **React TSX (`.tsx`)**: Supports function components, `forwardRef`, `memo`, and class components; extracts `props`, controlled callbacks (such as `onChange` / `onValueChange`), and `children` (string/number -> `'inline'`, other non-empty elements -> `'blocks'`, no `children` or void HTML elements -> `'none'`), filtering out inherited `@types/react` and DOM props.
- **Third-Party `.d.ts` Declarations**: Supports Element Plus, Reka UI (including Volar generic `.d.ts` files), and React declarations, automatically stripping Vue internal props (`class` / `style` / `key` / `ref` / `onVnode*`) and DOM attributes.
- **JSDoc `@imd-*` Annotations**:
  - Component-level: `@imd-content none | inline | blocks` explicitly overrides the content boundary; summary text populates `contract.description`.
  - Prop-level: `@imd-integer`, `@imd-min <n>`, `@imd-max <n>`, `@imd-min-length <n>`, `@imd-max-length <n>`, `@imd-ignore` (prop defaults are extracted from `withDefaults(...)` / destructuring, and `model` is inferred from `defineModel` or paired prop/event contracts).

---

## 3. Programmatic API

Beyond the Vite plugin, `@intelligent-md/compiler` exports standalone helpers and a reusable extractor for custom build scripts, CLI checks, and tests:

```ts
import {
  createContractExtractor,
  transformSource,
  extractComponentContract,
  formatDiagnostic
} from '@intelligent-md/compiler'

// 1. One-shot source transform
const result = transformSource('src/runtime.ts', sourceCode, { onUnavailable: 'error' })

// 2. Single component contract extraction
const single = extractComponentContract('src/MetricCard.vue', 'default', { name: 'MetricCard' })

// 3. Long-lived extractor reusing the TypeScript Program across files
const extractor = createContractExtractor({ root: process.cwd() })
const transformed = extractor.transform('src/runtime.ts')
for (const d of transformed.diagnostics) console.warn(formatDiagnostic(d))
extractor.invalidate('src/MetricCard.vue')
extractor.dispose()
```

---

## 4. Diagnostics & Graceful Degradation

- **Running without the compiler plugin**: `createIntelligentMD` throws `ContractError` at runtime, instructing you to provide an explicit `contract` or enable `@intelligent-md/compiler/vite`.
- **Controlling unanalyzable cases**: Set `onUnavailable: 'warn' | 'error' | 'silent'` to warn, fail builds, or ignore gracefully; partially inexpressible props or slots never block extraction of the remaining contract (suppress partial warnings with `warnPartial: false`).

| Diagnostic Code | Typical Cause |
| --- | --- |
| `CONTRACT_UNAVAILABLE` | `component: null`, native HTML tag (e.g., `'div'`), untyped JS component, or dynamic `components` reference |
| `SPREAD_UNAVAILABLE` | Unverifiable `...spread` inside the `components` registry object |
| `DYNAMIC_KEY_UNAVAILABLE` | Computed property key (`[key]: Comp`) in the registry object |
| `SFC_UNAVAILABLE` | Unsupported SFC syntax (such as external `<script src="...">`) |
| `COMPILER_UNAVAILABLE` | TypeScript `Program` could not load the target file |
| `RESERVED_PROP_SKIPPED` | Skipped runtime-reserved prop (`id`, `bind`, `action`, `args`) |
| `UNSUPPORTED_PROP_TYPE` | Prop type cannot map to a pure JSON `Shape` (e.g., function or complex union) |
| `DUPLICATE_PROP_ALIAS` | Conflicting alias after `props` mapping |
| `SLOTS_INDETERMINATE` / `NAMED_SLOTS_IGNORED` | Indeterminate slot usage (falls back to `defaultContent`) or named slots present |
| `EVENT_NOT_SERIALIZABLE` / `CONVERTER_UNTYPED` | Non-JSON event payload or untyped `encode`/`decode` converter |
| `INVALID_ANNOTATION` | Invalid `@imd-*` JSDoc tag value (e.g., `@imd-min` on a non-numeric prop) |
