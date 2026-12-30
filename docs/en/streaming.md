# Streaming Rendering, Preview & Fault Tolerance

[Quick Start](getting-started.md) · [Components & UI Libraries](components.md) · [Actions, Services & LLM Integration](actions-services.md) · [Official Kits](kits.md) · [API Reference](api.md)

`intelligent-md` is built for chunk-by-chunk LLM output: prose, math, layouts, and components that have already arrived become interactive immediately before the response finishes, while an incomplete tag or a throwing component degrades locally without blocking the rest of the document.

---

## 1. Streaming Preview Policy (`preview`)

A component's `preview` option determines how it mounts **while the component itself or one of its ancestors is still unclosed**:

| Configuration | Applicable Components | Behavior |
| --- | --- | --- |
| Omitted (default) | Standard components that do not declare `services` / `actions` / `requires` | Registration automatically enables `preview: true`: block and inline containers mount immediately once the opening tag `>` passes validation and stream child content; fully closed child controls inside an unclosed preview container mount immediately in source order |
| `preview: false` | Components that must wait for a complete closing tag or rely entirely on skeleton placeholders | Disables preview; held in `Snapshot.placeholders` until closed. If the stream breaks, unclosed containers fall back to text and attempt to recover subsequent top-level headings |
| `preview: 'partial'` | Components without external side effects | Once the opening tag name is confirmed (e.g., `<Progress ` or `::progress{`), mounts the same instance early and streams parsed closed props, `bind`, and unclosed string / array / object prefixes while passing `streaming: true` |
| `preview: { partial: true, atomic?, require? }` | Third-party components or components with indivisible fields (such as math expressions) | Automatically stays in `placeholders` / `skeleton` until every prop path in `require` is ready, then mounts and streams remaining fields; paths in `atomic` wait until fully closed before committing |
| `preview: { items: '<prop>' }` | Presentational leaf components with a required array-of-objects prop | Appends each array element object incrementally only after that element object is fully closed and validated |

### Safety Guarantees
- **External side-effect isolation**: Components declaring `services`, `actions`, or `requires` (such as `Map` or `FeatureCard`) cannot enable `preview`. They never mount a real instance or fire service requests until both the component itself and all ancestor containers are confirmed closed.
- **No shared-state pollution or false diagnostics**: While `streaming: true`, the parser safely trims unclosed inline math (`$...$` / `\(...\)`) and incomplete escapes/surrogate pairs. The runtime does not write unconfirmed default values into `session.state` and suppresses transient `INVALID_BINDING` diagnostics (for example, clamping the displayed value when `min` arrives before `value`), committing seamlessly once the tag closes while preserving the node `key` and component instance.

### Detecting Streaming State: `useStreaming()`

Components can use `useStreaming()` internally to check whether their opening tag or props are currently streaming (for example, to hide a reset button or display an inline placeholder while streaming):

```tsx
// React: returns boolean directly
import { useStreaming } from '@intelligent-md/react'

function MetricCard({ title }: { title?: string }) {
  const streaming = useStreaming()
  return <section data-streaming={streaming || undefined}>{title ?? 'Loading…'}</section>
}
```

```ts
// Vue 3: returns ComputedRef<boolean>
import { useStreaming } from '@intelligent-md/vue'

const streaming = useStreaming()
// Read streaming.value in template or render function
```

---

## 2. Skeleton Placeholders (`skeleton` & `Snapshot.placeholders`)

When a component is not yet eligible to mount (such as components with `services` / `actions`, `preview: false`, or unsatisfied `preview.require`), the parser never leaks raw half-written tags. Instead, it records the exact parent path, insertion index, and permission-filtered safe props in `Snapshot.placeholders`.

The host can enable skeleton placeholders at two levels:

1. **Component-level skeleton (recommended)**: Pass a custom skeleton component tailored to that component's height and layout in its registration (receiving the resolved safe display props as props), set `skeleton: true` to use the built-in default skeleton, or set `skeleton: false` to disable it explicitly:

```tsx
const FeatureCard: Registration = {
  component: FeatureCardView,
  skeleton: FeatureCardSkeleton, // Receives { title, description, ... }
  services: ['media.resolve'],
  requires: { props: { image: ['media.resolve'] } },
  contract: { /* ... */ }
}
```

2. **Renderer-level default skeleton**: Enable only when you want a uniform fallback for all pending non-layout components:

```tsx
// React
<IntelligentMarkdown session={session} skeleton={true} />
// Or pass a custom global skeleton component (receives { name, props, messages })
<IntelligentMarkdown session={session} skeleton={CustomSkeleton} />
```

```vue
<!-- Vue 3 -->
<IntelligentMarkdown :session="session" :skeleton="true" />
```

> [!NOTE]
> Built-in layouts (`layout: true`) and registrations with `component: null` do not generate default skeletons. Hosts can hot-swap `skeleton` implementations via `runtime.replaceComponents(...)`.

Click **Stream** in the card below to watch height-matched skeleton placeholders transition cleanly into live controls as tokens arrive:

```mdx live title="Streaming Preview & Skeletons"
<Card title="Streaming Demo">
<Alert title="Partial prop readiness" tone="info">Skeletons hold layout height before required props arrive, then swap in-place into real controls.</Alert>
<ProgressBar label="Loading progress" bind="streamDemo" value={76} tone="result" />
<Slider label="Drag live" bind="streamDemo" />
</Card>
```

---

## 3. Streaming Animations for Text & Math (`#text`/`#math` & `renderText`/`renderMath`)

The renderers expose interception hooks for text and math so you can synchronize character-by-character text fade-ins and math entrances on a shared timeline without altering the Markdown AST:

- **Vue 3**: Use `#text="{ value }"` and `#math="{ tex, display, node }"` scoped slots
- **React**: Pass `renderText={(value: string) => ReactNode}` and `renderMath={(node: ReactNode, info: { tex: string; display: boolean }) => ReactNode}`

```tsx
<IntelligentMarkdown
  session={session}
  renderText={value => <AnimatedText value={value} />}
  renderMath={(node, { display }) => <AnimatedMath node={node} display={display} />}
/>
```

- `#text` / `renderText` applies to prose text nodes, inline code, and code block contents;
- `#math` / `renderMath` applies to inline math (`display: false`) and block math (`display: true`) in prose. During streaming, the parser automatically holds back unclosed inline `$...$` at the end of a line (releasing it immediately upon the closing `$`, newline, or `finish()`), and KaTeX caches renders synchronously after first load to prevent raw-TeX flicker;
- Component props and the inside of `content: 'inline'` control tags bypass both hooks so component internals remain intact.

### Two Common Pitfalls When Integrating Animations

1. **Idempotency guard in `useLayoutEffect` under React `<StrictMode>` with a shared timeline**: When a batch of streamed content mounts, `<StrictMode>` runs "initial mount -> simulated unmount -> remount" across the newly mounted subtree. If a per-character text component (such as `AnimatedText`) uses a ref to skip re-queuing and keeps its earlier `animation-delay`, while a math wrapper (such as `AnimatedMath`) clears its animation in cleanup and requests a new delay from the shared timeline on remount, the math expression gets scheduled after subsequent text in the same batch—appearing as if later text has already appeared while the preceding formula is still blank. Add a ref-based idempotency guard to one-shot entrance wrappers and let `animationend` / `animationcancel` clean up animation state (see [playground/astra/document.tsx](../../playground/astra/document.tsx)).
2. **List markers and outer decorations appearing prematurely**: During high-speed model bursts, per-character/math `animation-delay` only applies to inner child nodes, so outer `<li>` `::marker` bullets (as well as `<blockquote>` left borders and `<pre>`/`<code>` background boxes) immediately appear at `opacity: 1`—creating a line of floating bullets ahead of lagging text. Similarly, pausing mid-stream on `- ` or held-back trailing `$...$` produces an empty `<li></li>`. When the first visible character or formula receives its `delay`, synchronize an opacity-only fade-in with the same `animation-delay` on any un-entered ancestor `li` / `blockquote` / `pre` / `code` (without `filter: blur`, to avoid double blurring or affecting nested components), paired with CSS `:is(li, blockquote):empty { opacity: 0 }` (see [playground/text-animation.ts](../../playground/text-animation.ts) and [playground/blur-in.css](../../playground/blur-in.css)).

---

## 4. Display Prop Recovery (`recoverDisplayProps`)

When generating MDC or JSON props containing TeX formulas, LLMs occasionally omit the colon type prefix (e.g., writing `xMin=-4` instead of `:xMin="-4"`) or forget to escape backslashes (e.g., `\frac`, `\Delta`, `\(x\)`).

When connecting to LLM streaming output, you can explicitly enable `recoverDisplayProps: true` (off by default) in `runtime.open(...)` or `parse(...)`:

```ts
const session = runtime.open({
  documentId: 'chat-1',
  format: 'mdc',
  recoverDisplayProps: true
})
```

Safety boundaries:
- Applies **only** to display props on purely presentational components (no `model`, `events`, `actions`, `services`, or `requires`);
- Full type and constraint validation still runs after recovery, recording a `RECOVERED_PROP` warning with the original source range;
- `id`, `bind`, `action`, `args`, and interactive or service-enabled components never participate in automatic recovery.

---

## 5. Error Isolation, Retry & Diagnostics

### Per-Component Error Boundaries
The Vue renderer wraps each custom component instance with `onErrorCaptured`, and the React renderer wraps each with an independent `ErrorBoundary`:
- When a single component throws during `encode`, render, or mount, only that instance's subscriptions, actions, and in-flight requests are cleaned up, displaying fallback copy and a "Retry" button in place;
- Surrounding prose and other components continue working normally; appending new paragraphs never triggers automatic retries for failed components;
- Clicking "Retry" recreates only that failed instance and increments its generation, automatically resolving the corresponding `RENDER_FAILED` / `INVALID_CONVERSION` diagnostic on success.
- If a custom layout override component is missing or fails to render, the renderer preserves and renders its child content directly in original order.

> [!TIP] Try Local Fault Isolation Live
> The `ProgressBar` below intentionally receives an out-of-range value `120`. Click **Code** and change `value={120}` to `value={45}` to clear the diagnostic immediately while keeping the neighboring controls interactive.

```mdx live title="Live Fault Isolation Demo"
<Slider label="Task progress" bind="faultDemo" value={45} />
<ProgressBar label="Out-of-range test" bind="faultDemo" value={120} />
<Meter label="Healthy control stays active" bind="faultDemo" />
```

### Listening for Diagnostics
- **Live callback**: Receive `{ documentId, revision, kind: 'added' | 'resolved', diagnostic }` via `createIntelligentMD({ onDiagnostic })`.
- **Current snapshot**: Read all currently unresolved diagnostics via `session.getSnapshot().diagnostics`.
- **Source locations**: Every diagnostic with a `range` uses half-open `[start, end)` UTF-16 code unit offsets into the raw input string, which can be sliced directly with `source.slice(range.start, range.end)`.

### Common Diagnostic Codes Reference

| Diagnostic Code | Phase | Typical Trigger | Recovery Mode |
| --- | --- | --- | --- |
| `UNCLOSED_COMPONENT` | `parse` | Component lacks a closing marker when the stream ends | `keep` for preview containers, `text` for standard containers |
| `UNCLOSED_MATH` | `parse` | Block math lacks closing `$$` | `text` |
| `UNKNOWN_COMPONENT` | `parse` | Unregistered tag appears in the document | Extracts readable text (`text`) |
| `INVALID_PROP` / `DUPLICATE_PROP` | `parse` | Prop fails type/range check or is declared twice | Falls back to `default` if present, otherwise `text` |
| `RECOVERED_PROP` | `parse` | `recoverDisplayProps: true` automatically repaired a display prop | `default` (warning) |
| `DUPLICATE_ID` | `parse` | Duplicate component `id` declared (first confirmed wins) | `text` |
| `INVALID_ACTION` / `UNKNOWN_TARGET` | `parse` / `action` | Action name/args mismatch or target instance does not exist | `disable` |
| `INVALID_CONTENT` | `validate` | `none` contains child content or `inline` contains block/interactive children | `text` |
| `UNAVAILABLE_COMPONENT` | `validate` | Component is registered as `component: null` | `text` |
| `INVALID_BINDING` / `INVALID_EVENT` | `state` | Shared value out of bounds or event payload violates contract | `disable` / `keep` |
| `INVALID_CONVERSION` / `RENDER_FAILED` | `render` | `encode`/`decode` error or view render/mount exception | `retry` |
| `SERVICE_DENIED` / `SERVICE_TIMEOUT` / `INVALID_RESULT` / `SERVICE_FAILED` | `service` | Service unauthorized, timed out, returned invalid schema, or threw | `keep` / `disable` |
| `INPUT_LIMIT` / `ATTRIBUTE_LIMIT` / `PENDING_LIMIT` / `INVALID_NESTING` | `parse` | Exceeded parser quota or maximum nesting depth | `text` |

---

## 6. Parsing Limits (`limits`)

You can configure parser protection limits in `runtime.open({ limits })` or `parse({ limits })` (all length units are UTF-16 code units, all values must be positive safe integers, and `maxDepth <= 100`):

| Field | Default | Behavior When Exceeded |
| --- | ---: | --- |
| `maxInputLength` | `1,048,576` | Parses the prefix as unfinished input, keeps the excess as static text, and reports `INPUT_LIMIT` |
| `maxDepth` | `100` | Falls back locally on excessive nesting and reports `INVALID_NESTING` |
| `maxAttributeLength` | `65,536` | Falls back when a single component attribute segment is too long and reports `ATTRIBUTE_LIMIT` |
| `maxPendingLength` | `65,536` | Displays pending segment as raw text temporarily when too long and reports `PENDING_LIMIT` |
