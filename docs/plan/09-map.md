# 09 地图组件与滑块联动

[模块索引](README.md) · [行程示例](examples/README.md) · [服务调度](08-services.md)

**验证目标**　让一份行程文档同时使用普通 UI 控件和需要独立实例的地图。模型只写 `Map`、`Slider` 和 `Button`。宿主负责具体 SDK、底图与服务实现。首版使用 Leaflet 验证真实浏览器行为，使用本地模拟地图验证故障与业务逻辑。

## 1. 公开契约

| 能力 | 数据约定 | 谁负责处理 |
| --- | --- | --- |
| `id` | 文档内唯一，例如 `travel-map` | 会话按 ID 路由 |
| `bind` | 指向整数状态，例如 `zoom` | 会话将其映射到 `zoom` 与 `zoomChange` |
| `zoom` | 0 至 18 的整数，演示初值为 8 | 地图视图校验 SDK 读写值 |
| `place` | 可选非空地名，用作初始定位 | 地图组件在地点变化时查询 |
| `flyTo` | `{ "place": "西湖" }` | 查询坐标并移动中心，不主动调整缩放 |
| `fitBounds` | `{ "southWest": { "lat": 30, "lng": 120 }, "northEast": { "lat": 31, "lng": 121 } }` | 本地计算视野，完成后回写实际缩放 |

坐标统一传具名字段。地图视图负责转换成具体 SDK 的顺序。示例范围要求南边界低于北边界、西边界小于东边界，暂不处理跨日期变更线的边界框。实际 SDK 若允许小数缩放，首版适配器配置整数步进并在事件结束时读取最终值。

从 `@intelligent-md/components/map-contract` 可直接导入 `mapContract`、`placeInput` 和 `point`。以下 `Shape` 描述供 [总计划](PLAN.md) 中的地图和地名服务复用。它们只含数据，在没有地图 SDK 时也能加载。

```ts
const text = { type: 'string', minLength: 1 } as const satisfies Shape
const zoomLevel = { type: 'integer', min: 0, max: 18 } as const satisfies Shape
const placeInput = {
  type: 'object',
  fields: { place: { ...text, required: true } }
} as const satisfies Shape
const point = {
  type: 'object',
  fields: {
    lat: { type: 'number', min: -90, max: 90, required: true },
    lng: { type: 'number', min: -180, max: 180, required: true }
  }
} as const satisfies Shape
const boundsInput = {
  type: 'object',
  fields: {
    southWest: { ...point, required: true },
    northEast: { ...point, required: true }
  }
} as const satisfies Shape
```

结构验证通过后，定位处理器还要拒绝去掉空白后为空的地名。`fitBounds` 在调用 SDK 前比较两个角的经纬度，拒绝南北或东西顺序错误的范围。

能力依赖在 [地图注册项](PLAN.md) 的 `requires` 中按字段列出。`requires.props.place` 与 `requires.actions.flyTo` 都指向 `geocode`。初始化时先检查这两项，不能因为地名查询缺失就跳过地图挂载。

同一份 `components.Map` 可以创建多张地图。`actions.flyTo` 只给出参数类型，每张地图就绪后通过自己的 `ctx.handle('flyTo', handler)` 登记实际处理器。处理器按 `ctx.call('geocode', { place }, { signal })` 查询坐标。`travel-map.flyTo` 是文档中的实例动作，`geocode` 只在宿主配置与组件代码中使用，文档不能直接调用它。

## 2. SDK 适配面

```ts
type Point = { lat: number, lng: number }
type Bounds = { southWest: Point, northEast: Point }

type MapAdapter = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: Point): void
  fitBounds(bounds: Bounds): void
  onZoomEnd(listener: () => void): () => void
  resize(): void
  destroy(): void
}
```

`@intelligent-md/components/map` 导出 `MapAdapter` 和 `createMapView(factory)`。工厂接收 `(container: HTMLElement, zoom: number)`，同步返回适配器或返回 `Promise<MapAdapter>`。每个 `MapView` 持有独立实例。参考[本地模拟](../../playground/adapters.ts)和[Leaflet 实现](../../playground/leaflet.ts)。容器测量、`resize()` 和 SDK 监听留在 Web 实现里。将来接原生地图时可以使用异步回调读取视野，无需模拟 DOM 或照搬同步方法。各端统一第 1 节的坐标、缩放和动作语义，更新完成后只提交仍有效的实例结果。

## 3. 首次挂载与双向更新

1. 地图组件收到有效的状态和具有尺寸的容器后创建实例。使用当前会话值，流中已经调到 12 时不再先闪回 8。
2. 登记缩放、尺寸监听和 `fitBounds`、`flyTo` 处理器。地名服务可用时才允许路由 `flyTo`，并按 `place` 启动一次初始定位。缺少服务时使用宿主配置的初始视野。
3. 滑块变化先写入会话。地图比较 `getZoom()` 与新值，不同才调用 `setZoom`。SDK 的 `zoomend` 回调将最终值与会话再比较，不同时才发出 `zoomChange`。
4. `flyTo` 成功时按当前缩放移动中心。`fitBounds` 属于新的视野操作，应使尚未完成的地名定位失效，防止迟到查询把地图移走。
5. 容器从隐藏变为可见时执行 `resize`，不重建实例。卸载时先使异步结果失效，再解绑事件、解除尺寸观察、注销动作并销毁地图。

## 4. 两张地图共存

```mdx
<Map id="morning" bind="morningZoom" place="杭州" />

<Map id="afternoon" bind="afternoonZoom" place="西湖" />

<Button action="afternoon.fitBounds" args={{"southWest":{"lat":30,"lng":120},"northEast":{"lat":31,"lng":121}}}>
查看下午路线范围
</Button>
```

宿主分别初始化 `morningZoom` 和 `afternoonZoom`。点击按钮只改变第二张地图。若刻意让两者共用同一个 `bind`，缩放会联动，但地图中心和实例动作仍分别管理。将按钮目标写成不存在的 ID 时，不允许自动选取第一张地图。

## 5. 失效模式和验收

- **已知地图契约，缺少视图实现**　宿主可按 [组件动作与生命周期](07-component-actions.md) 显式配置 `component: null`。在原位保留已校验的地名或「地图不可用」占位。关闭指向该实例的动作，地图挂载和地名查询均为 0。滑块仍可读写 `zoom`，后续正文正常显示。
- **无地名服务**　初始地图可平移、缩放，按坐标查看范围可用。依赖地名的按钮禁用，不发送请求。
- **查询失败**　保留原视野和缩放，地图附近显示重试入口。用户随后拖动滑块仍然有效。
- **底图或 SDK 初始化失败**　能保留底图外的有效交互时仅报告图层异常。实例不可用时保留地点文字和局部重试按钮，正文、其他地图与共享状态不受影响。
- **切换 UI 库和追加内容**　记录地图实例标识、挂载次数和地名查询次数，三项均不变。
- **浏览器验收**　实际拖拽、键盘调节、隐藏再展开、连续切换地点和关闭文档。检查容器显示正常，监听器、处理器和未完成查询都在卸载后释放。

[浏览器测试](../../tests/web/maps.browser.ts)分别验证本地模拟视图和真实 Leaflet 实例。示意图离线生成，不包含外部瓦片服务。操作步骤见[演示应用](12-playground.md)，计数与边界见[验收记录](release.md)。
