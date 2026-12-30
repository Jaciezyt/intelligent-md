# Sample Inputs, Expected Trees, and Recovery Cases

[Home](../../../README.md) · [Getting Started](../getting-started.md) · [Streaming & Fault Tolerance](../streaming.md) · [Compatibility Matrix](../COMPATIBILITY.md)

[Parser tests](../../../tests/parser.test.ts) read these samples to verify structure and source locations. [Vue streaming tests](../../../tests/web/vue.test.ts) and [React streaming tests](../../../tests/web/react.test.ts) verify instances, state, and service call counts. [Browser test fixtures](../../../tests/web/fixtures/playback.ts) read the same set of source files and append a second map and range button to the full itinerary.

## Normal Inputs

| File | Purpose |
| --- | --- |
| [hangzhou.mdx](../../examples/hangzhou.mdx) | Includes numeric props, shared state, a map instance ID, and a button with object arguments |
| [hangzhou.mdc](../../examples/hangzhou.mdc) | MDC equivalent of the same content, using colon-prefixed attributes for numbers and objects |
| [hangzhou.tree.json](../../examples/hangzhou.tree.json) | Shared semantic tree expected from both inputs, excluding source locations, runtime keys, and user state |
| [layout.mdx](../../examples/layout.mdx) | MDX syntax for built-in layouts and a shared slider |
| [layout.mdc](../../examples/layout.mdc) | Identical nested layouts and numeric column count, testing deep equality with the MDX semantic tree |
| [mean-value.mdx](../../examples/mean-value.mdx) | [Chat component](../chat.md) demo of Lagrange's Mean Value Theorem with nine cards, a function plot, a proof flow, and both math formats |

The host registers `Card`, `Slider`, `Button`, and `Map` in `components`, and provides demo lookup under top-level `services.geocode`. Parser tests only require logical contracts. The normal itinerary starts at `zoom = 8`. Deep tree equality checks must not ignore component children, numeric types, action arguments, or heading levels. The tree remains immutable after user interaction, while state is asserted separately.

## Recovery Inputs

Each record in [recovery.json](../../examples/recovery.json) provides `id`, `mdx`, `mdc`, and `expect`. Each format opens an independent session, and all recovery cases initialize with `zoom = 13`. String inputs are appended at once, while arrays are appended sequentially chunk by chunk with a flush after each chunk. When `afterFirst` is present, assertions run after the first chunk commits and before the next chunk arrives. Finally, `finish()` is called, simulated services settle, and `expect` is checked.

| Assertion | Meaning |
| --- | --- |
| `diagnostic` | Expected primary diagnostic code; `null` indicates no active diagnostic |
| `textInOrder` | Readable text appearing in order; fallback text is permitted in between |
| `topLevelHeading` | Must be a level-2 heading that is a direct child of the root node, not merely matching plain text |
| `codeContains` | Specified text remains inside a code node |
| `disabledLabel` | Label text is visible but the action is disabled; simulated clicks must not trigger requests |
| `mounts` | Cumulative number of successful mounts for the specified instance since session start |
| `serviceCalls` | Actual number of invocations entering the demo service `run`, including initial geolocation |
| `zoom` | Final shared state value; must not be overwritten by invalid input or late-arriving queries |

Omitted fields mean the case imposes no constraint on that assertion. For `missing-end`, tests also verify that no erroneous splitting occurs inside code or strings. For `duplicate-id`, tests verify that only the first map is interactive. For `split-place`, character-by-character streaming is also run to ensure queries only start after true tag closure.
