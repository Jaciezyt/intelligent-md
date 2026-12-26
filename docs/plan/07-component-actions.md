# 07 组件动作与实例生命周期

[模块索引](README.md) · [组件注册](05-components.md) · [宿主服务](08-services.md) · [地图示例](09-map.md)

**给现有组件增加能力**　滑块通常只收发数值。地图还要响应定位命令，图表可能需要高亮某个数据点。在同一个 `components` 注册项上加 `actions` 即可。需要查询数据时再声明 `services`。两项都可独立使用。

## 1. 以本地图表为例

```ts
const runtime = createIntelligentMD({
  components: {
    Chart: {
      component: ChartView,
      contract: {
        description: '显示数值并允许选择数据点',
        content: 'none',
        props: { data: numberList, selected: pointIndex },
        model: { prop: 'selected', event: 'select' },
        events: { select: pointIndex }
      },
      actions: { highlight: indexInput }
    }
  }
})
```

这里的 `Chart` 不需要服务。用户点击数据点时，视图发出 `select` 事件。其他节点要高亮图表里的数据点时，可用 `action="sales-chart.highlight"` 调用 `id="sales-chart"` 的图表。`actions.highlight` 只声明允许的参数，处理函数由每个图表实例在就绪后登记。

`numberList` 表示有限数数组，`pointIndex` 是非负整数，`indexInput` 是含 `index` 的对象。运行时先按契约检查索引是否为非负整数。执行 `highlight` 前还要按当前数据长度检查范围。若数据已变短，保留图表、拒绝此次操作并给出局部反馈。

公开描述包含组件名、可用输入、事件载荷和动作参数。`component` 是宿主实现引用，只交给渲染器。服务凭据、SDK 句柄以及处理函数都不能进入语义树或提示词。

同一份公开描述可以对应多个平台实现。Web 的 `ChartView` 可以等待 DOM 容器，未来原生实现可以等待本地视图完成布局。组件在就绪后通过上下文登记动作并发送事件，调用方无需持有具体视图。若只有契约而无视图，按 [局部容错](11-recovery.md) 处理。

**仅注册契约**　宿主可在组件注册项中显式传入 `component: null`，其余契约字段保持不变。这样可以复用独立的地图描述，无需导入地图视图或 SDK。解析器仍能识别名称和校验字面量，运行时标记该节点不可交互，[模型输入 JSON](10-prompt.md) 省略该组件及其动作。未声明契约时仍按未知组件处理。

## 2. 运行时上下文

渲染器为每个实例注入一个受限上下文。以下接口描述首版最小能力。实际接入可按契约推导更具体的参数类型。

```ts
type ComponentContext<Actions extends Record<string, Json> = Record<string, Json>> = {
  emit(event: string, value: Json): void
  handle<K extends keyof Actions & string>(name: K, run: (input: Actions[K]) => Promise<void> | void): () => void
  call(service: string, input: Json, options: { signal: AbortSignal }): Promise<Json>
  onDispose(cleanup: () => void): void
}
```

例如 `ChartView` 在自己的挂载逻辑中取得 `ctx` 和本地 `chart` 后，可以登记高亮处理器。运行时先按 `indexInput` 校验，实例再核对当前数据长度。

```ts
declare const ctx: ComponentContext<{ highlight: { index: number } }>
const stop = ctx.handle('highlight', ({ index }) => {
  if (index >= chart.size()) throw new RangeError('Point is not available')
  chart.highlight(index)
})
ctx.onDispose(stop)
```

此处显式标注 `ctx` 接收的高亮动作参数为 `{ index: number }`，`indexInput` 要求非负整数。上下文仅由渲染器交给当前组件实例，文档无法传入或替换它。

- `emit` 校验已声明事件，再交给会话更新状态。来自 SDK 的大对象先在组件内提取必要的公开值。
- `handle` 将处理器登记到当前实例，返回注销函数。同一实例、同一动作只能有一个有效处理器。没有显式 ID 的组件可以展示和发事件，无法被其他节点按 ID 调用。
- `call` 只能调用组件声明且宿主允许的服务，输入和输出都需验证。需要并发控制时使用 [服务调度规则](08-services.md)。
- `onDispose` 登记释放逻辑。注册资源后立即记录对应释放函数，避免初始化中途抛错造成泄漏。

## 3. 实例如何运行

| 阶段 | 组件实例做什么 | 运行时做什么 |
| --- | --- | --- |
| 注册 | 声明属性、事件、动作、服务与依赖 | 检查名称唯一和契约完整性，不初始化 SDK |
| 等待 | 等真实容器和有效输入 | 按钮保持不可用，保留静态内容 |
| 挂载 | 建立实例、监听器和处理器 | 分配实例代次，登记就绪动作 |
| 更新 | 只向 SDK 发送变化后的字段 | 保持键稳定，忽略旧一代事件 |
| 失败 | 报告受影响的能力并清理相关资源 | 能局部停用时保留视图，实例损坏时提供回退 |
| 卸载 | 取消任务、解除监听、销毁 SDK | 先令代次失效，再注销动作和订阅 |

异步初始化完成时再次检查当前实例是否仍然有效。若实例已卸载，立即释放刚创建的资源。清理函数应可重复调用，建议按登记的相反顺序执行。一个清理函数的异常不能跳过后续清理。

## 4. 依赖缺失只影响对应功能

组件注册项的 `services` 是服务名列表，顶层 `services` 是宿主提供的实现表。只有两边都包含且宿主当前允许的服务才可调用。`requires.props` 和 `requires.actions` 按字段列出必需服务。以地图为例，`place` 和 `flyTo` 依赖 `geocode`。`zoom`、`fitBounds` 无此依赖。没有地名服务时仍允许挂载地图，并从模型说明中移除地名定位能力。

提交动作前重新检查当前依赖和处理器状态。组件或服务未就绪时不积压用户命令。恢复后由用户决定是否再次操作。组件只公开必要动作，不能让文档遍历 SDK 对象。

## 5. M3 验收

1. 在同一份文档中创建两张同名类型、不同 ID 的图表，触发一次高亮，只命中目标实例。
2. 模拟首次挂载失败、异步完成晚于卸载、重复卸载。每份资源只被有效释放一次，没有残留处理器。
3. 向实例发送未知动作、越界索引和未声明事件，图表与邻近正文不受影响。
4. 将地图服务从配置中移除，纯本地图表的动作和事件保持可用。
