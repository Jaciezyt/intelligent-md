# Shared State, Instance Actions, External Services & LLM Integration

[Quick Start](getting-started.md) · [Components & UI Libraries](components.md) · [Streaming & Fault Tolerance](streaming.md) · [FunctionPlot Kit](function-plot.md) · [Map Kit](map.md) · [API Reference](api.md)

---

## 1. Shared State (`bind`)

Multiple components that declare `model` can share the same session state via `bind="<key>"` without any glue code (drag the slider or click the buttons below):

```mdx live title="Shared State Sync (bind)"
<Card title="Reading Progress Sync">
<ProgressBar label="Read" bind="reading" value={65} tone="result" />
<Slider label="Reading progress" bind="reading" min={0} max={100} />
<Row gap="sm">
<Button bind="reading" target={25}>Set 25%</Button>
<Button bind="reading" target={100} variant="primary">Mark Done</Button>
</Row>
</Card>
```

Note: `<Button bind="reading" target={...}>` above uses a custom numeric-target `Button` registration in the docs sandbox (while standard `Button` emits `press` for `action`).

How it works:
- **Initial value source**: If `runtime.open({ initialState })` already contains the key, all bound components read from `initialState`; otherwise, the first confirmed mounted bound component writes its prop value or default value into session state.
- **Constraint validation & numeric fallback (`bindingFallback`)**: Before writing, the runtime checks that **every** active component bound to the same key can accept the new value (such as `min`, `max`, `step`, and type constraints on `Slider` and `NumberField`). When numeric controls sharing a `bind` key specify different steps or ranges (for example, a `Slider` with default `step=1` paired with a `NumberField` using `step=5`), or a user types an off-step number, configure `bindingFallback` on `createIntelligentMD`, `runtime.open`, or `createBlogStore`:
  - `'snap'` (default): Intersects `min`/`max`/`step` across active numeric peers sharing the same `bind` key and aligns their projected props (so both slider dragging and keyboard arrow keys step smoothly on the shared grid); off-step or peer-clamped writes within the emitter's own bounds snap/clamp to the nearest valid shared value without reporting `INVALID_EVENT`.
  - `'keep'`: Leaves projected props unchanged and silently retains the last valid value on off-step or peer-range mismatches without reporting `INVALID_EVENT`.
  - `'strict'`: Strictly rejects any write that fails any bound control's `step` or bounds and reports `INVALID_EVENT`.
  - Across all modes, invalid types (`NaN`, strings), values outside the emitter's own `[min, max]`, and `integer` shape violations still reject and report `INVALID_EVENT`.
- **Host read/write**: The host can read the current value anytime via `session.getSnapshot().state`, or update state externally by calling `session.setState('reading', 80)`.

---

## 2. Instance Actions (`id`, `action`, `args`)

Components that declare a `press` event (such as `Button`) can dispatch contract-validated actions to a target instance using `action="<id>.<actionName>"` and `args={{...}}`:

```mdx
<Map id="travel-map" place="Hangzhou" bind="zoom" />

<Button action="travel-map.flyTo" args={{"place":"West Lake"}}>
View West Lake
</Button>
```

Try contract-validated instance action routing live below (clicking the buttons dispatches `action="board.ping"` and `action="board.reset"` to the `id="board"` instance):

```mdx live title="Instance Action Routing (id / action / args)"
<ActionBoard id="board" title="Action Dispatch Log" initial="Ready" />
<Row gap="sm">
<Button action="board.ping" args={{"label":"Focus West Lake","tone":"info"}}>Focus West Lake</Button>
<Button action="board.ping" args={{"label":"Save Itinerary","tone":"success"}} variant="primary">Save Itinerary</Button>
<Button action="board.reset" variant="ghost">Clear Log</Button>
</Row>
```

> [!TIP]- What happens if the target is missing or `args` are invalid?
> If the target instance has not mounted yet, lacks service permissions, or receives `args` that violate the `actions` contract, the runtime automatically disables the trigger button while keeping its text and surrounding prose readable.

### Registering Handlers in the Target Component

The target component declares an `actions` schema in its registration, then registers a handler after mount by calling `ctx.handle(actionName, handler)` via `useInstanceContext()`:

```tsx
// Inside a React component
import { useEffect } from 'react'
import { useInstanceContext } from '@intelligent-md/react'

function MapPanel() {
  const ctx = useInstanceContext()

  useEffect(() => {
    const stop = ctx.handle('flyTo', async input => {
      const { place } = input as { place: string }
      await moveCameraTo(place)
    })
    return stop
  }, [ctx])

  return <div />
}
```

```ts
// Inside Vue 3 setup
import { onBeforeUnmount } from 'vue'
import { useInstanceContext } from '@intelligent-md/vue'

const ctx = useInstanceContext()
const stop = ctx.handle('flyTo', async input => {
  await moveCameraTo((input as { place: string }).place)
})
onBeforeUnmount(stop)
```

Runtime guarantees:
- Trigger buttons automatically receive `disabled: true` if the target instance is not mounted, has not registered the handler, the action arguments violate the contract, or a required service is unauthorized.
- The button can appear either before or after the target component in the document; once the target is ready, the button enables automatically.
- When an instance unmounts, is hot-swapped, or retries, handlers from the previous instance are invalidated immediately so clicks never route to a stale instance.
- Inspect all currently active instances (`key`, `generation`, and registered `actions`) via `session.instances()`.

---

## 3. External Service Dispatch (`services`)

Components should never hardcode `fetch` calls or API keys. Instead, they invoke named services injected by the host in `createIntelligentMD({ services })`.

### Registering Services & Authorization Policy

A service can be a concise function or a strongly typed definition with `input` / `output` schemas:

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'

const runtime = createIntelligentMD({
  components: {
    Map: {
      component: MapView,
      contract: { /* ... */ },
      services: ['geocode'],
      requires: {
        props: { place: ['geocode'] },
        actions: { flyTo: ['geocode'] }
      },
      actions: {
        flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } }
      }
    }
  },
  services: {
    geocode: {
      input: { type: 'object', fields: { place: { type: 'string', required: true } } },
      output: {
        type: 'object',
        fields: {
          lat: { type: 'number', min: -90, max: 90, required: true },
          lng: { type: 'number', min: -180, max: 180, required: true }
        }
      },
      async run(input, { signal }) {
        const { place } = input as { place: string }
        const res = await fetch('/api/geocode?q=' + encodeURIComponent(place), { signal })
        if (res.status === 404) throw new Error('PLACE_NOT_FOUND')
        if (!res.ok) throw new Error('UPSTREAM_ERROR')
        return await res.json()
      }
    }
  },
  authorize: (service, component, documentId) => {
    return service === 'geocode' && component === 'Map' && documentId.startsWith('trip-')
  },
  timeoutMs: 10_000, // Default: 10000 ms
  maxActive: 32      // Default: max 32 in-flight requests per runtime
})
```

### Calling Services from a Component

```ts
const ctx = useInstanceContext()

if (ctx.canCall('geocode')) {
  const point = await ctx.call(
    'geocode',
    { place: 'West Lake' },
    {
      signal: controller.signal,
      group: 'location', // A new request in the same group automatically aborts the previous in-flight request to prevent out-of-order overwrites
      output: pointShape // Optional: consumer-side stricter output validation
    }
  )
}
```

Service dispatcher features:
- **Least privilege**: A call is permitted only when the component explicitly declares the service name in its registration's `services` list, the service is defined in `services`, and `authorize` returns `true`.
- **Dynamic permission revocation**: Call `runtime.refreshPermissions()` after policy changes to immediately abort newly unauthorized in-flight requests, disable actions depending on those services, and hide affected capabilities in the next `generatePrompt()`.
- **Error code sanitization**: Domain error codes formatted as `UPPER_SNAKE_CASE` (such as `PLACE_NOT_FOUND`, length <= 64) thrown by a service are passed through verbatim to the caller and diagnostics; all other arbitrary error messages are normalized to `SERVICE_FAILED` to avoid leaking internal details.
- **Automatic cleanup**: Unmounting a component or calling `session.dispose()` automatically aborts all in-flight requests for that instance. Monitor current active count via `runtime.activeRequests()`.

---

## 4. Exporting Component Contracts & LLM Streaming Integration

### Exporting Model Input JSON

Calling `runtime.generatePrompt({ format, documentId })` synchronously returns a compact JSON string describing the exact syntax, reserved attributes, and available components allowed for the current document (automatically filtered by `component !== null` and `authorize` permissions; private `ui`, UI library mappings, `skeleton`, `preview`, and service implementations are never leaked):

```ts
const contractJson = runtime.generatePrompt({
  format: 'mdx',
  documentId: 'turn-1'
})
```

Example output structure:

```json
{
  "format": "mdx",
  "syntax": {
    "indent": 0,
    "math": { "inline": "$...$", "display": "$$\n...\n$$" },
    "block": "<Tag>\n{children}\n</Tag>",
    "leaf": "<Tag />",
    "string": "key=\"value\"",
    "json": "key={JSON}"
  },
  "attributes": {
    "id": { "type": "string", "unique": true },
    "bind": { "type": "string", "requires": "model" }
  },
  "components": {
    "Slider": {
      "content": "none",
      "props": {
        "label": { "type": "string" },
        "max": { "type": "number", "default": 100 },
        "min": { "type": "number", "default": 0 },
        "step": { "type": "number", "default": 1 },
        "value": { "type": "number", "default": 0 }
      },
      "model": { "prop": "value", "event": "change" },
      "events": { "change": { "type": "number" } }
    }
  }
}
```

### Typical Chat Integration Flow

1. **Assemble the System Prompt**: Include `runtime.generatePrompt({ format, documentId })` in the system prompt, instructing the model to use only the listed components and fields, place component tags on their own lines, and avoid emitting scripts or JSX expressions.
2. **One Session per Turn**: When a user message arrives, call `runtime.open({ documentId, format, recoverDisplayProps: true })` and pass `session` directly to `<IntelligentMarkdown>`.
3. **Feed Streaming Deltas**: Parse `delta.content` from SSE / streaming responses and call `session.append(delta)` incrementally.
4. **Stop & Cleanup**: When the user clicks "Stop", abort the upstream HTTP request and call `session.finish()` in `finally` to preserve generated valid content. Call `session.dispose()` on all historical sessions when clearing the conversation or closing the page.

See [playground/shared/server.ts](../../playground/shared/server.ts) and [Playground & Chat Debugging](chat.md) for a complete end-to-end chat proxy and multi-turn management example.
