# Function Plot Kit (@intelligent-md/function-plot)

[Getting Started](getting-started.md) · [UI Presets](presets.md) · [Map Kit](map.md) · [API Reference](api.md)

`@intelligent-md/function-plot` plots 1–4 mathematical function curves and up to 6 interactive parameter sliders via declarative JSON in documents. Its contract and numerical logic are completely framework-agnostic—featuring a safe expression parser (never calls `eval` or `Function`), automatic discontinuity/pole gap sampling, and a pure SVG canvas supporting mouse and keyboard arrow-key point inspection—with zero-dependency isolation between **Vue 3** and **React** view entrypoints.

---

## Subpath Exports

| Import Path | Target Environment | Primary Exports |
| --- | --- | --- |
| `@intelligent-md/function-plot` | Vue 3 | `presetFunctionPlot`, `functionPlotView`, `Plot`, `functionPlotContract`, `functionPlotPreview`, `expressionSyntax`, `parameterNames`, `compileExpression`, `samplePlot`, `ticks`, `formatNumber` |
| `@intelligent-md/function-plot/react` | React 18/19 | `presetFunctionPlot`, `functionPlotView`, `Plot`, `functionPlotContract`, `functionPlotPreview`, `expressionSyntax`, `parameterNames` |
| `@intelligent-md/function-plot/view` | Vue 3 (without default canvas) | `functionPlotView`, `Curve`, `Parameter`, `PlotProps` |
| `@intelligent-md/function-plot/canvas` | Vue 3 | `Plot` |
| `@intelligent-md/function-plot/contract` | Framework-agnostic / Server | `functionPlotContract`, `expressionSyntax`, `parameterNames`, `functionPlotPreview` |
| `@intelligent-md/function-plot/expression` | Framework-agnostic / Server | `compileExpression` |
| `@intelligent-md/function-plot/plot` | Framework-agnostic / Server | `samplePlot`, `ticks`, `formatNumber` |

---

## Quick Integration

### Using the Kit Preset (Recommended)

`@intelligent-md/function-plot` exports `presetFunctionPlot()` directly (root entry for Vue, `/react` for React). It includes the SVG `Plot` and streaming preview, and resolves `Slider` (plus optional paired `NumberField`), `Button`, and `Text` from the active UI preset or host registry via `useComponents()`. If a required control such as `Slider`, `Button`, or `Text` is missing, rendering throws a missing-component error.

**React · AstraFoundry**

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [presetAstra(), presetFunctionPlot()]
})
```

**Vue 3 · Element Plus**

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [presetElementPlus(), presetFunctionPlot()]
})
```

### Manual Integration (React / Vue 3)

For custom UI libraries, register `functionPlotView()` as `FunctionPlot` and provide private `Plot` and `Text` controls via the renderer's `ui` prop (kept out of the model contract):

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'

const runtime = createIntelligentMD({
  components: {
    Button: { component: 'button', events: { press: 'onClick' } },
    Slider: MySlider,
    FunctionPlot: {
      ...functionPlotView(),
      // Optional: enable streaming preview with atomic updates for complete curve expressions and parameter items
      preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
    }
  }
})

// Provide private Plot and Text via ui at render time (or override them explicitly in functionPlotView({ Plot, Slider, Button, Text }))
<IntelligentMarkdown session={session} ui={{ Plot, Text: 'strong' }} />
```

For **Vue 3**, the setup is identical: import `functionPlotView` and `Plot` from `@intelligent-md/function-plot`, map `Button`'s `press` event to `'click'`, and pass `:ui="{ Plot, Text: 'strong' }"` to the renderer.

---

## Live Interactive Demo

Drag parameters $a$ and $b$ or scrub along the axes below to try `@intelligent-md/function-plot` live:

```mdx live title="Interactive FunctionPlot Demo"
<FunctionPlot
  title="Parabola $y = ax^2 + bx$"
  curves={[{"expression":"a*x^2 + b*x","label":"$y = ax^2 + bx$"}]}
  parameters={[
    {"name":"a","min":-3,"max":3,"value":1,"step":0.25},
    {"name":"b","min":-4,"max":4,"value":0,"step":0.5}
  ]}
  xMin={-5}
  xMax={5}
  yMin={-10}
  yMax={10}
  cursor={2}
/>
```

---

## Supported Expression Syntax

- **Variables & Parameters**: independent variable `x`; parameter names `a..z` (excluding `e` and `x`); constants `pi` (or `π`), `e`.
- **Operators**: `+` `-` `*` `/` `^` (supports implicit multiplication such as `2x`, `ax^2`, `(x-1)(x-3)`).
- **Unary Functions**: `sin` `cos` `tan` `asin` `acos` `atan` `sinh` `cosh` `tanh` `sqrt` `cbrt` `abs` `exp` `ln` `log` `log10` `log2` `floor` `ceil` `round` `sign`.
- **Binary Functions & Conditionals**: `min` `max` `pow` `atan2`; piecewise conditional `if(cond, thenExpr, elseExpr)` (supports `<` `<=` `>` `>=` `==` `!=`).

---

## React / Vue `Plot` SVG CSS Theme Variables

Both `Plot` renderers use the same CSS variables.

| CSS Variable | Purpose |
| --- | --- |
| `--imd-plot-curve-1` – `--imd-plot-curve-4` | Colors for curves 1–4 and their readout values |
| `--imd-plot-axis` | Coordinate axis color |
| `--imd-plot-grid` | Grid line color |
| `--imd-plot-cursor` | Dashed inspection cursor line color |
| `--imd-plot-surface` | Stroke background color for inspection dots |
