# 函数图套件（@intelligent-md/function-plot）

[快速上手](getting-started.md) · [UI 预设](presets.md) · [地图套件](map.md) · [API 参考](api.md)

`@intelligent-md/function-plot` 用于在文档中以声明式 JSON 绘制 1–4 条数学函数曲线与最多 6 个可交互参数滑块。契约与数值计算完全与前端框架无关，自带安全数值表达式解析器（不调用 `eval` / `Function`）、极点/间断点自动断线采样，以及支持鼠标和键盘方向键取点的纯 SVG 画布；**Vue 3** 与 **React** 视图入口彼此零依赖隔离。

---

## 子入口一览

| 导入路径 | 适用环境 | 主要导出 |
| --- | --- | --- |
| `@intelligent-md/function-plot` | Vue 3 | `presetFunctionPlot`、`functionPlotView`、`Plot`、`functionPlotContract`、`functionPlotPreview`、`expressionSyntax`、`parameterNames`、`compileExpression`、`samplePlot`、`ticks`、`formatNumber` |
| `@intelligent-md/function-plot/react` | React 18/19 | `presetFunctionPlot`、`functionPlotView`、`Plot`、`functionPlotContract`、`functionPlotPreview`、`expressionSyntax`、`parameterNames` |
| `@intelligent-md/function-plot/view` | Vue 3（不含默认画布） | `functionPlotView`、`Curve`、`Parameter`、`PlotProps` |
| `@intelligent-md/function-plot/canvas` | Vue 3 | `Plot` |
| `@intelligent-md/function-plot/contract` | 无框架 / 服务端 | `functionPlotContract`、`expressionSyntax`、`parameterNames`、`functionPlotPreview` |
| `@intelligent-md/function-plot/expression` | 无框架 / 服务端 | `compileExpression` |
| `@intelligent-md/function-plot/plot` | 无框架 / 服务端 | `samplePlot`、`ticks`、`formatNumber` |

---

## 快速接入

### 使用预设（推荐）

`@intelligent-md/function-plot` 直接提供 `presetFunctionPlot()`（Vue 用根入口，React 用 `/react`），自动复用当前 UI 预设提供的 `Slider`（含可选并排 `NumberField`）、`Button` 与 `Text`，并自带流式预览。若宿主既未引入 UI 预设也未注册 `Slider`、`Button`、`Text`，渲染时会抛出缺少控件的错误。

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

### 手动接入（React / Vue 3）

在自定义 UI 库中接入时，将 `functionPlotView()` 注册为 `FunctionPlot`，并通过渲染器的 `ui` 传入私有 `Plot` 与 `Text`（不会暴露给模型契约）：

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
      // 可选：开启流式预览，对曲线表达式和参数数组按完整项原子更新
      preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
    }
  }
})

// 渲染时通过 ui 提供私有的 Plot 与 Text（也可在 functionPlotView({ Plot, Slider, Button, Text }) 中显式覆盖）
<IntelligentMarkdown session={session} ui={{ Plot, Text: 'strong' }} />
```

在 **Vue 3** 中使用完全相同的配置结构，只需改为从 `@intelligent-md/function-plot` 导入 `functionPlotView` 与 `Plot`、将 `Button` 的事件映射为 `{ press: 'click' }`，并在渲染时传入 `:ui="{ Plot, Text: 'strong' }"`。

---

## 实时交互演示

直接拖动参数 $a$、$b$ 或在画布上滑动取点，体验 `@intelligent-md/function-plot` 的实时交互效果：

```mdx live title="FunctionPlot 实时交互演示"
<FunctionPlot
  title="抛物线 $y = ax^2 + bx$"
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

## 支持的表达式语法

- **自变量与参数**：自变量 `x`；参数名 `a..z`（排除 `e` 与 `x`）；常量 `pi`（或 `π`）、`e`。
- **运算符**：`+` `-` `*` `/` `^`（支持隐式乘法，如 `2x`、`ax^2`、`(x-1)(x-3)`）。
- **一元函数**：`sin` `cos` `tan` `asin` `acos` `atan` `sinh` `cosh` `tanh` `sqrt` `cbrt` `abs` `exp` `ln` `log` `log10` `log2` `floor` `ceil` `round` `sign`。
- **二元函数与分段条件**：`min` `max` `pow` `atan2`；条件表达式 `if(cond, thenExpr, elseExpr)`（支持 `<` `<=` `>` `>=` `==` `!=`）。

---

## React / Vue `Plot` SVG CSS 主题变量

React 与 Vue 的 `Plot` 共用以下配色变量。

| CSS 变量 | 作用 |
| --- | --- |
| `--imd-plot-curve-1` ～ `--imd-plot-curve-4` | 第 1–4 条曲线与读数色 |
| `--imd-plot-axis` | 坐标轴颜色 |
| `--imd-plot-grid` | 网格线颜色 |
| `--imd-plot-cursor` | 取点虚线颜色 |
| `--imd-plot-surface` | 取点圆点描边底色 |
