# 官方套件指南

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [流式与容错](streaming.md) · [动作、服务与模型接入](actions-services.md) · [API 参考](api.md)

仓库在 `kits/` 下提供两个可选的领域视图套件：`@intelligent-md/map` 与 `@intelligent-md/function-plot`。两者的契约、计算逻辑均与前端框架无关，并各自提供独立的 **Vue 3** 与 **React** 视图入口（React 入口零 Vue 依赖，Vue 入口零 React 依赖）。

---

## 1. 通用函数图 `@intelligent-md/function-plot`

支持在文档中以声明式 JSON 绘制 1–4 条数学函数曲线与最多 6 个可交互参数滑块，自带安全数值表达式解析器（不调用 `eval` / `Function`）、极点/间断点自动断线采样，以及支持鼠标和键盘方向键取点的纯 SVG 画布。

### 子入口一览

| 导入路径 | 适用环境 | 主要导出 |
| --- | --- | --- |
| `@intelligent-md/function-plot` | Vue 3 | `functionPlotView`、`Plot`、`functionPlotContract`、`expressionSyntax`、`parameterNames`、`compileExpression`、`samplePlot`、`ticks`、`formatNumber` |
| `@intelligent-md/function-plot/react` | React 18/19 | `functionPlotView`、`Plot`、`functionPlotContract`、`expressionSyntax`、`parameterNames` |
| `@intelligent-md/function-plot/view` | Vue 3（不含默认画布） | `functionPlotView`、`Curve`、`Parameter`、`PlotProps` |
| `@intelligent-md/function-plot/canvas` | Vue 3 | `Plot` |
| `@intelligent-md/function-plot/contract` | 无框架 / 服务端 | `functionPlotContract`、`expressionSyntax`、`parameterNames` |
| `@intelligent-md/function-plot/expression` | 无框架 / 服务端 | `compileExpression` |
| `@intelligent-md/function-plot/plot` | 无框架 / 服务端 | `samplePlot`、`ticks`、`formatNumber` |

### 在 React 中接入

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

// 渲染时通过 ui 提供私有的 Plot 与 Text（不暴露给模型契约）
// 也可直接在 functionPlotView({ Plot, Slider, Button, Text }) 中显式覆盖
<IntelligentMarkdown session={session} ui={{ Plot, Text: 'strong' }} />
```

### 在 Vue 3 中接入

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'

const runtime = createIntelligentMD({
  components: {
    Button: { component: 'button', events: { press: 'click' } },
    Slider: MyVueSlider,
    FunctionPlot: {
      ...functionPlotView(),
      preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
    }
  }
})
// 渲染时传 :ui="{ Plot, Text: 'strong' }"
```

### 文档写法示例

```mdx
<FunctionPlot
  title="抛物线 $y = a x^2 + b x + c$"
  curves={[{"expression":"a*x^2 + b*x + c","label":"$y = ax^2 + bx + c$"}]}
  parameters={[
    {"name":"a","min":-3,"max":3,"value":1,"step":0.25},
    {"name":"b","min":-4,"max":4,"value":0,"step":0.5}
  ]}
  xMin={-5}
  xMax={5}
/>
```

### 支持的表达式语法
- 自变量：`x`；参数名：`a..z`（排除 `e` 与 `x`）；常量：`pi`（或 `π`）、`e`。
- 运算符：`+` `-` `*` `/` `^`（支持隐式乘法如 `2x`、`ax^2`、`(x-1)(x-3)`）。
- 一元函数：`sin` `cos` `tan` `asin` `acos` `atan` `sinh` `cosh` `tanh` `sqrt` `cbrt` `abs` `exp` `ln` `log` `log10` `log2` `floor` `ceil` `round` `sign`。
- 二元函数：`min` `max` `pow` `atan2`；分段条件：`if(cond, thenExpr, elseExpr)`（支持 `<` `<=` `>` `>=` `==` `!=`）。

### React `Plot` SVG CSS 主题变量

React 版 `Plot` 支持通过 CSS 变量定制配色：
- `--imd-plot-curve-1` ～ `--imd-plot-curve-4`：第 1–4 条曲线与读数色
- `--imd-plot-axis`：坐标轴颜色
- `--imd-plot-grid`：网格线颜色
- `--imd-plot-cursor`：取点虚线颜色
- `--imd-plot-surface`：取点圆点描边底色

---

## 2. 地图套件 `@intelligent-md/map`

提供声明式 `<Map>` 契约（支持 `place`、`zoom`、`bind="zoom"` 双向缩放同步、`flyTo` 与 `fitBounds` 动作、可选 `geocode` 服务、容器尺寸就绪等待与失败重试）。

### 子入口一览

| 导入路径 | 适用环境 | 主要导出 |
| --- | --- | --- |
| `@intelligent-md/map` | Vue 3 | `mapContract`、`mapFallback`、`placeInput`、`point`、`mapView`、`createMapCanvas`、`createMapView` |
| `@intelligent-md/map/react` | React 18/19 | `mapContract`、`mapFallback`、`placeInput`、`point`、`mapView`、`createMapCanvas`、`createMapView` |
| `@intelligent-md/map/view` | Vue 3（不含 DOM SDK 桥接） | `mapView`、`MapController` |
| `@intelligent-md/map/canvas` | Vue 3 | `createMapCanvas`、`createMapView`、`MapAdapter`、`MapFactory` |
| `@intelligent-md/map/contract` | 无框架 / 服务端 | `mapContract`、`mapFallback`、`placeInput`、`point`、`Point`、`Bounds` |
| `@intelligent-md/map/leaflet` | 浏览器（需安装 `leaflet`） | `createLeafletMap` |

### 使用 `createMapView` 快速接入（支持 Leaflet 或任意地图 SDK）

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { createMapView, mapContract, mapFallback, placeInput, point } from '@intelligent-md/map/react'
// Vue 3 请改为：from '@intelligent-md/map'
import { createLeafletMap } from '@intelligent-md/map/leaflet'

const leafletFactory = createLeafletMap({ lat: 30.25, lng: 120.15 }, (map, L) => {
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map)
})

const runtime = createIntelligentMD({
  components: {
    Slider: MySlider,
    Button: { component: 'button', events: { press: 'onClick' } },
    Map: {
      ...mapContract,
      fallback: mapFallback,
      component: createMapView(leafletFactory)
    }
  },
  services: {
    geocode: {
      input: placeInput,
      output: point,
      async run(input, { signal }) {
        // 返回 { lat, lng }，未找到时可 throw new Error('PLACE_NOT_FOUND')
        return await lookupPlace((input as { place: string }).place, signal)
      }
    }
  }
})
```

### 接入自定义地图 SDK（实现 `MapAdapter`）

实现以下 7 个方法即可接入 Mapbox、高德、Google Maps 或自定义 SVG 地图：

```ts
type MapAdapter = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: { lat: number; lng: number }): void
  fitBounds(bounds: { southWest: Point; northEast: Point }): void
  onZoomEnd(listener: () => void): () => void
  resize(): void
  destroy(): void
}
```

传入 `createMapView((container, initialZoom) => adapter)`（同步或返回 `Promise<MapAdapter>` 均可）。`createMapCanvas` 会自动监听容器 `ResizeObserver`，待宽高非零后再初始化 SDK，并在卸载或中止时安全调用 `destroy()`。

### 使用 `mapView()` 自定义 UI 控件

如果希望状态文案和「重试地图」「重试定位」按钮也使用宿主 UI 库组件，可使用 `mapView()` 配合 `useComponents` / `ui`：

```ts
// 注册
Map: mapView({ MapCanvas: createMapCanvas(myMapFactory) })
// 渲染器 ui 传入 { Text: MyText, Button: MyButton }（或直接复用 components.Button）
```

### 能力降级行为
- **省略 `services.geocode`**：地图仍可正常显示、手动缩放、与滑块同步 `bind="zoom"` 并执行 `fitBounds`；依赖 `geocode` 的 `place` 属性和 `flyTo` 动作自动禁用。
- **注册 `component: null`**：仅展示 `mapFallback` 文本（有 `place` 时显示地名，否则显示「地图不可用」），不发任何服务请求，关联按钮保持禁用。
