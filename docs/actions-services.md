# 共享状态、实例动作、外部服务与大模型集成

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [流式与容错](streaming.md) · [FunctionPlot 套件](function-plot.md) · [Map 套件](map.md) · [API 参考](api.md)

---

## 1. 共享状态（`bind`）

多个声明了 `model` 的组件可以通过 `bind="<key>"` 共享同一份会话状态，无需编写胶水代码（直接拖动滑块或点击按钮试试）：

```mdx live title="双向状态联动（bind）"
<Card title="阅读进度联动">
<ProgressBar label="已读" bind="reading" value={65} tone="result" />
<Slider label="阅读进度" bind="reading" min={0} max={100} />
<Row gap="sm">
<Button bind="reading" target={25}>设为 25%</Button>
<Button bind="reading" target={100} variant="primary">标为读完</Button>
</Row>
</Card>
```

注：上方示例中的 `<Button bind="reading" target={...}>` 使用了文档沙箱自定义的数值目标 `Button` 注册（标准 `Button` 仅声明 `press` 事件以配合 `action`）。

工作机制：
- **初始值来源**：若 `runtime.open({ initialState })` 已经包含该键，所有绑定组件读取 `initialState`；否则第一个确认挂载的绑定组件把自身属性或默认值写入会话状态。
- **约束校验与数值容错（`bindingFallback`）**：写入前运行时会校验**所有**绑定同一键的可用组件是否都能接受新值（例如 `Slider`、`NumberField` 的 `min`、`max`、`step` 与类型约束）。当多个数值控件共用 `bind` 但步长/范围不同（例如 `Slider` 默认 `step=1` 与 `NumberField` 的 `step=5`），或手动输入偏移步长值时，可通过 `createIntelligentMD({ bindingFallback })` / `runtime.open({ bindingFallback })` / `createBlogStore({ bindingFallback })` 控制回退策略：
  - `'snap'`（默认）：自动求同 `bind` 活跃数值控件的 `min`/`max`/`step` 交集并对齐投影属性（拖滑块与键盘方向键均按交集步长平滑步进）；写入落在自身值域内但偏移步长或超出对端范围的数值时，自动就近吸附/夹紧到合法值，不报 `INVALID_EVENT`。
  - `'keep'`：不改写控件投影属性，偏移步长或对端范围冲突的写入静默保留上次合法值，不报 `INVALID_EVENT`。
  - `'strict'`：严格校验，任何不符合任意绑定控件步长或范围的写入一律拒绝并报告 `INVALID_EVENT`。
  - 无论何种模式，类型非法（如 `NaN`、字符串）、超出触发控件自身 `[min, max]` 或违反 `integer` 契约的写入仍始终拒绝并报告 `INVALID_EVENT`。
- **宿主读写**：宿主可随时通过 `session.getSnapshot().state` 读取当前值，或调用 `session.setState('reading', 80)` 从外部更新状态。

---

## 2. 实例动作（`id`、`action`、`args`）

按钮等声明了 `press` 事件的组件，可以通过 `action="<id>.<actionName>"` 与 `args={{...}}` 向指定实例派发受契约校验的动作：

```mdx
<Map id="travel-map" place="杭州" bind="zoom" />

<Button action="travel-map.flyTo" args={{"place":"西湖"}}>
查看西湖
</Button>
```

下面直接演示受契约校验的实例动作路由（点击按钮会通过 `action="board.ping"` / `action="board.reset"` 向 `id="board"` 实例派发带参数动作）：

```mdx live title="实例动作派发（id / action / args）"
<ActionBoard id="board" title="实例动作记录" initial="就绪" />
<Row gap="sm">
<Button action="board.ping" args={{"label":"定位西湖","tone":"info"}}>定位西湖</Button>
<Button action="board.ping" args={{"label":"保存行程","tone":"success"}} variant="primary">保存行程</Button>
<Button action="board.reset" variant="ghost">清空记录</Button>
</Row>
```

> [!TIP]- 动作目标未就绪或参数非法时会怎样？
> 如果目标实例尚未挂载、权限不足，或者 `args` 不符合 `actions` 契约，运行时会自动禁用对应按钮，并保留按钮文案与周围文档完全可读，不会抛出未捕获异常。

### 在目标组件内注册处理器

目标组件在注册项中声明 `actions` Schema，并在挂载后通过 `useInstanceContext()` 调用 `ctx.handle(actionName, handler)` 注册处理器：

```tsx
// React 组件内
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
// Vue 3 setup 中
import { onBeforeUnmount } from 'vue'
import { useInstanceContext } from '@intelligent-md/vue'

const ctx = useInstanceContext()
const stop = ctx.handle('flyTo', async input => {
  await moveCameraTo((input as { place: string }).place)
})
onBeforeUnmount(stop)
```

运行时保证：
- 目标实例未挂载、未登记对应处理器、动作参数不合契约或所需服务未获授权时，触发按钮自动处于 `disabled: true`。
- 按钮可以出现在目标组件之前或之后，目标就绪后按钮自动启用。
- 实例卸载、热换库或重试后，旧实例的处理器立即失效，点击不会路由给过期实例。
- 可通过 `session.instances()` 查看当前所有活跃实例的 `key`、`generation` 与已登记 `actions`。

---

## 3. 外部服务调度（`services`）

组件不要直接写死 `fetch` 或密钥，而是通过宿主在 `createIntelligentMD({ services })` 中注入的命名服务发起调用。

### 注册服务与权限策略

服务既可以是简洁函数，也可以是带 `input` / `output` Schema 的强类型定义：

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
  timeoutMs: 10_000, // 默认 10000 ms
  maxActive: 32      // 默认每个运行时最多 32 个在途请求
})
```

### 在组件中调用服务

```ts
const ctx = useInstanceContext()

if (ctx.canCall('geocode')) {
  const point = await ctx.call(
    'geocode',
    { place: '西湖' },
    {
      signal: controller.signal,
      group: 'location', // 同 group 内的新请求会自动取消上一次在途请求，避免乱序覆盖
      output: pointShape // 可选：消费者额外收窄输出校验
    }
  )
}
```

服务调度器特性：
- **最小权限**：组件必须在注册项 `services` 中显式声明服务名，且 `services` 表已提供该服务、`authorize` 返回 `true` 才允许调用。
- **动态吊销权限**：权限策略变化后调用 `runtime.refreshPermissions()`，运行时会立即中止已失去权限的在途请求、禁用依赖该服务的动作，并在下一轮 `generatePrompt()` 中隐藏相关能力。
- **错误码脱敏**：服务抛出形如 `UPPER_SNAKE_CASE`（如 `PLACE_NOT_FOUND`，长度 <= 64）的领域错误码会原样透传给调用方和诊断；其他任意异常信息统一归并为 `SERVICE_FAILED`，避免泄漏敏感内部细节。
- **自动清理**：组件卸载或 `session.dispose()` 时自动中止该实例所有在途请求；可通过 `runtime.activeRequests()` 监控当前在途数。

---

## 4. 导出组件契约与大模型流式集成

### 导出模型输入 JSON

调用 `runtime.generatePrompt({ format, documentId })` 会同步返回紧凑 JSON 字符串，精确描述当前文档允许模型使用的语法、保留属性以及所有可用组件（按 `component !== null` 与 `authorize` 权限自动过滤；私有的 `ui`、UI 库映射、`skeleton`、`preview` 与服务实现绝不泄漏到结果中）：

```ts
const contractJson = runtime.generatePrompt({
  format: 'mdx',
  documentId: 'turn-1'
})
```

导出结构示例：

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

### 典型对话接入流程

1. **组装 System Prompt**：将 `runtime.generatePrompt({ format, documentId })` 拼入系统提示词，要求模型仅使用列出的组件与字段、组件标签独占一行且不输出脚本/JSX 表达式。
2. **每轮独立会话**：收到用户提问时 `runtime.open({ documentId, format, recoverDisplayProps: true })`，并立即把 `session` 交给 `<IntelligentMarkdown>`。
3. **流式喂入增量**：解析 SSE / 流式响应的 `delta.content`，逐段调用 `session.append(delta)`。
4. **中断与收尾**：用户点「停止」时中止上游 HTTP 请求并在 `finally` 中调用 `session.finish()`，保留已生成且可用的内容；清空对话或关闭页面时对全部历史会话调用 `session.dispose()`。

完整的端到端对话代理与多轮管理参考 [playground/shared/server.ts](../playground/shared/server.ts) 与 [docs/chat.md](chat.md)。
