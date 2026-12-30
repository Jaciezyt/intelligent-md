# 地图套件（@intelligent-md/map）

[快速上手](getting-started.md) · [函数图套件](function-plot.md) · [状态、动作与服务](actions-services.md) · [API 参考](api.md)

`@intelligent-md/map` 提供声明式 `<Map>` 契约，支持 `markers` 兴趣点、`routes` 路线、`place`、`zoom`、`bind="zoom"` 双向缩放同步、`flyTo` 与 `fitBounds` 动作、可选 `geocode` 服务、容器尺寸就绪等待与失败重试。契约与计算逻辑与框架无关，**Vue 3** 与 **React** 视图入口各自独立、互不依赖。

---

## 子入口一览

| 导入路径 | 适用环境 | 主要导出 |
| --- | --- | --- |
| `@intelligent-md/map` | Vue 3 | `mapContract`、`mapFallback`、`placeInput`、`point`、`mapView`、`createMapCanvas`、`createMapView` |
| `@intelligent-md/map/react` | React 18/19 | `mapContract`、`mapFallback`、`placeInput`、`point`、`mapView`、`createMapCanvas`、`createMapView` |
| `@intelligent-md/map/view` | Vue 3（不含 DOM SDK 桥接） | `mapView`、`MapController` |
| `@intelligent-md/map/canvas` | Vue 3 | `createMapCanvas`、`createMapView`、`MapAdapter`、`MapFactory` |
| `@intelligent-md/map/contract` | 无框架 / 服务端 | `mapContract`、`mapFallback`、`placeInput`、`point`、`Point`、`Bounds`、`MapMarker`、`MapRoute`、`MapDrawing`、`MapColor`、`MapProps` |
| `@intelligent-md/map/providers` | Vue / React 共用，按需加载 SDK | `createGoogleMap`、`createMapboxMap`、`createAMap`、`createAppleMap`、`MapFactory`、`MapAdapter`、`MapController` |
| `@intelligent-md/map/leaflet` | 浏览器（需安装 `leaflet`） | `createOpenStreetMap`、`addOpenStreetMap`、`createLeafletMap` |

---

## 让模型标记地点和绘制路线

注册地图视图后，`runtime.generatePrompt({ format })` 会在地图的 `props` 中列出 `markers` 和 `routes` 的 JSON 结构和限制。模型只输出数据，Vue 与 React 视图负责绘制。两个属性可以单独使用，也可以组合使用，无需 `geocode` 服务。

下面的 MDX 和 MDC 表示同一条示意路线。坐标仅用于演示。

```mdx
<Map
  markers={[{"lat":30.261,"lng":120.154,"label":"断桥","color":"green"},{"lat":30.254,"lng":120.133,"label":"孤山"}]}
  routes={[{"color":"blue","points":[{"lat":30.261,"lng":120.154},{"lat":30.255,"lng":120.143},{"lat":30.254,"lng":120.133}]}]}
/>
```

```mdc
::map{:markers='[{"lat":30.261,"lng":120.154,"label":"断桥","color":"green"},{"lat":30.254,"lng":120.133,"label":"孤山"}]' :routes='[{"color":"blue","points":[{"lat":30.261,"lng":120.154},{"lat":30.255,"lng":120.143},{"lat":30.254,"lng":120.133}]}]'}
::
```

| 属性 | 输入规则 |
| --- | --- |
| `markers` | 最多 50 个兴趣点（POI）。每个点必填 `lat` 和 `lng`，可选 `label`（1–80 个字符的纯文本）和 `color`（默认红色） |
| `routes` | 最多 8 条折线。每条必填 `points`，按顺序给出 2–128 个 `{ lat, lng }` 坐标，可选 `color`（默认蓝色） |
| 坐标与颜色 | 纬度范围为 −90 到 90，经度范围为 −180 到 180。颜色可选 `blue`、`green`、`red`、`orange`、`purple` |

未指定 `place` 时，单个位置会居中并保留缩放，多点会自动调整地图范围。指定 `place` 时优先按地名定位。拖动、缩放或切换示例底图不会清空标记。空间不足时，重叠的标签会自动避让或隐藏。

> [!TIP] 给模型的提示词示例
> 根据提供的坐标，在 Map 的 markers 中标出起终点，在 routes 的 points 中按顺序连接途经点。省略 place，让地图自动显示全部地点。未知坐标请向用户询问，使用近似值时明确说明是示意路线。

> [!NOTE] 折线与坐标系说明
> 折线按输入顺序连接坐标，不会查询道路、规划步行或驾车路线，也不会计算距离和用时。需要沿道路展示时，宿主可先从路线服务获取路径坐标，再将符合点数限制的折线传入 `routes`。高德地图的标记和路线也要使用与底图一致的坐标系。

---

## 接入第三方地图

宿主选择地图工厂 `factory`，把它交给 `createMapView`。所有底图共用同一份 MDX / MDC、缩放状态和动作。SDK、凭据、瓦片地址都留在宿主代码中，不进入组件契约和模型提示词。

下面的浏览器示例使用 `leaflet` 创建会话，将 `session` 传给 `IntelligentMarkdown` 即可显示地图。使用 Vue 3 时把第二行的导入路径改为 `@intelligent-md/map`。

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { createMapView, mapContract, mapFallback, placeInput, point } from '@intelligent-md/map/react'
import { createOpenStreetMap } from '@intelligent-md/map/leaflet'

const center = { lat: 30.26, lng: 120.16 }
const factory = createOpenStreetMap(center)
const runtime = createIntelligentMD({
  components: {
    Map: { ...mapContract, fallback: mapFallback, component: createMapView(factory) }
  },
  services: {
    geocode: {
      input: placeInput,
      output: point,
      run(input) {
        if ((input as { place: string }).place === '西湖') return { lat: 30.25, lng: 120.14 }
        throw new Error('PLACE_NOT_FOUND')
      }
    }
  }
})

const session = runtime.open({ format: 'mdx', documentId: 'tour', initialState: { zoom: 12 } })
session.append('<Map id="tour" place="西湖" bind="zoom" />')
session.finish()
```

`geocode` 由宿主单独提供，可替换为自己的地点库或接收 `signal` 的异步查询。切换底图不会自动把地名转发给服务商。若只需要初始中心、缩放和 `fitBounds`，可以省略 `services` 和 `place`。

### OpenStreetMap（OSM）

`createOpenStreetMap(center)` 使用 Leaflet 加载标准 OSM 瓦片并显示贡献者署名，无需 Key。使用公共服务时遵守其瓦片使用政策，保留署名，避免批量下载和离线预取。

可通过第二个参数 `{ tileUrl, attribution }` 配置自己的瓦片服务和署名。`attribution` 支持 HTML，只传入可信配置。

已有 Leaflet 实例可调用 `addOpenStreetMap(map, options)` 添加图层，返回值是可移除的 `L.TileLayer`。需要自定义图层时可继续使用 `createLeafletMap(center, (map, L) => { ... })`。

运行 `pnpm dev` 后打开 `?reka&example=map`，默认加载 OSM 在线瓦片。可在「底图」中切换到离线示意图，保留当前位置和缩放级别。服务端渲染项目请在浏览器中再导入 `@intelligent-md/map/leaflet`。

### 其他地图 SDK

以下代码片段各自替换上例的 Leaflet 导入和 `factory` 定义，沿用 `center`。只需安装所选服务商的依赖。`load(signal)` 可返回已初始化的 SDK 对象或 Promise，画布有尺寸后才执行，多个实例可复用同一 SDK。加载或构造失败时，点击「重试地图」会重新调用 `load`。请使用受域名限制的浏览器凭据，签名私钥和服务端密钥留在服务端。

**Google Maps JavaScript API** · 安装 `@googlemaps/js-api-loader`，TypeScript 项目可加装 `@types/google.maps`。在应用启动时调用一次 `setOptions`。可选的 `mapId` 用于指定地图样式。

```ts
import { setOptions, importLibrary } from '@googlemaps/js-api-loader'
import { createGoogleMap } from '@intelligent-md/map/providers'

setOptions({ key: googleMapsBrowserKey })
const factory = createGoogleMap({ center, load: () => importLibrary('maps') })
```

**Mapbox GL JS** · 安装 `mapbox-gl`。传入公开访问令牌，可用 `style` 覆盖默认的 Mapbox Standard 样式。

```ts
import 'mapbox-gl/dist/mapbox-gl.css'
import { createMapboxMap } from '@intelligent-md/map/providers'

const factory = createMapboxMap({
  center,
  accessToken: mapboxPublicToken,
  load: async () => (await import('mapbox-gl')).default
})
```

**高德地图 JS API 2.0** · 安装 `@amap/amap-jsapi-loader`，按高德要求在加载前配置安全代理。可指定 `mapStyle`。初始中心、`geocode` 结果与 `fitBounds` 边界要使用同一坐标系。中国大陆使用 GCJ-02，适配器只处理经纬度顺序。高德最小缩放为 2，建议把绑定滑块的 `min` 设为 2。

```ts
import { load } from '@amap/amap-jsapi-loader'
import { createAMap } from '@intelligent-md/map/providers'

const factory = createAMap({
  center,
  load: () => load({ key: amapBrowserKey, version: '2.0' })
})
```

**Apple Maps（MapKit JS）** · 安装 `@apple/mapkit-loader`，提供 MapKit JS 令牌。适配器根据画布宽度与可视地图矩形换算缩放级别。各 SDK 的小数缩放都会按契约取整并限制在 0–18。

```ts
import { load } from '@apple/mapkit-loader'
import { createAppleMap } from '@intelligent-md/map/providers'

const factory = createAppleMap({
  center,
  load: () => load({ token: mapKitToken, libraries: ['map'] })
})
```

---

## 接入自定义地图 SDK（实现 `MapAdapter`）

自定义 SVG 地图或其他 SDK 也可以实现同一套接口。

```ts
type MapAdapter = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: { lat: number; lng: number }): void
  fitBounds(bounds: { southWest: Point; northEast: Point }): void
  setDrawing?(drawing: MapDrawing): void
  onZoomEnd(listener: () => void): () => void
  resize(): void
  destroy(): void
}
```

自定义画布可通过 `setDrawing({ markers, routes })` 接收当前完整绘图数据，每次替换上一批图形，两个空数组表示清空。未实现该方法的旧适配器仍可缩放和定位，但不显示绘图。

传入 `createMapView((container, initialZoom, signal) => adapter)`，支持同步返回或返回 `Promise<MapAdapter>`。第三个参数可选，已有的双参数工厂仍可使用。`createMapCanvas` 通过 `ResizeObserver` 等待容器宽高非零，卸载时中止本次加载并调用 `destroy()`。自定义异步工厂可在加载完成后、创建地图前调用 `signal?.throwIfAborted()`。

---

## 使用 `mapView()` 自定义 UI 控件

如果希望状态文案和「重试地图」「重试定位」按钮也使用宿主 UI 库组件，可使用 `mapView()` 配合 `useComponents` / `ui`：

```ts
// 注册
Map: mapView({ MapCanvas: createMapCanvas(myMapFactory) })
// 渲染器 ui 传入 { Text: MyText, Button: MyButton }（或直接复用 components.Button）
```

---

## 能力降级行为

- **省略 `services.geocode`**：地图仍可正常显示、手动缩放、与滑块同步 `bind="zoom"` 并执行 `fitBounds`；依赖 `geocode` 的 `place` 属性和 `flyTo` 动作自动禁用。
- **注册 `component: null`**：仅展示 `mapFallback` 文本（有 `place` 时显示地名，否则显示「地图不可用」），不发任何服务请求，关联按钮保持禁用。
