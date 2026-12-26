# 04 运行时、文档状态和动作路由

[模块索引](README.md) · [流式处理](03-streaming.md) · [组件注册](05-components.md)

**职责**　运行时接收宿主提供的组件与服务。每份文档拥有独立的会话，负责接受输入、保存当前交互状态、路由实例动作和释放资源。渲染器只消费快照和发送事件，可在无 DOM 的测试中替换为记录器。

## 1. 宿主 API

```ts
type OpenOptions = {
  documentId: string
  format: 'mdx' | 'mdc'
  initialState?: Record<string, Json>
  limits?: ParseLimits
}

type Session = {
  append(chunk: string): void | 'SESSION_FINISHED' | 'SESSION_DISPOSED'
  flush(): void
  finish(): void
  getSnapshot(): Snapshot
  instances(): ReadonlyArray<{ key: string; generation: number; actions: readonly string[] }>
  subscribe(listener: (next: Snapshot) => void): () => void
  setState(key: string, value: Json): void
  dispose(): void
}

type Runtime = {
  readonly contracts: readonly ComponentContract[]
  open(options: OpenOptions): Session
  activeRequests(): number
  refreshPermissions(): void
  replaceComponents(next: ComponentRegistry): void
  generatePrompt(options: { format: 'mdx' | 'mdc'; documentId?: string }): string
}
```

`createIntelligentMD()` 默认注册六个[内置布局](15-layout.md)。只显示 Markdown 时调用 `createIntelligentMD({ layouts: false })`。`components` 可添加组件或覆盖内置布局。`ComponentRegistry` 是逻辑名称到视图或完整注册项的映射，详见 [组件注册](05-components.md)。`services` 与诊断回调 `onDiagnostic` 均可省略。

`generatePrompt` 从当前注册表导出[组件契约 JSON](10-prompt.md)。若授权策略依赖文档，传入与 `open` 相同的 `documentId`。

`limits` 与[解析器](02-parser.md)使用同一组配置，打开时校验并复制。`flush()` 同步提交待处理的输入，不结束会话。`instances()` 列出当前已连接的实例和处理器，实际调用还要检查目标与服务权限。`activeRequests()` 统计此运行时所有会话的在途请求。授权变化后调用 `refreshPermissions()`，详见[宿主服务](08-services.md)。

### 注册时如何分离数据与实现

1. 按组件名展开简写，使用标准契约或显式的 `contract`。将名称、动作、服务名及依赖合并到 `ComponentContract`。保留逻辑字段名，禁止把 `modelValue` 等库字段映射合入契约。
2. 通过 `createCatalog` 检查名称、别名、字段类型、模型和动作依赖。解析器接收纯契约数组，视图实现和转换器单独按规范名查找。仅注册契约的 `component: null` 不创建实例。
3. 按顶层 `services` 的键检查服务实现。按当前授权计算组件可用能力。服务缺失只停用依赖它的功能。模型输入和动作路由使用相同的授权策略，发起调用时重新检查权限。
4. 候选表通过校验后一起提交。配置错误指向具体字段，已有会话继续用上一次有效配置。文档中单个节点的输入错误按 [局部容错](11-recovery.md) 处理。

### 更换组件实现

`replaceComponents(next)` 接收完整组件表，保留现有服务表和所有会话。首版要求组件名集合及逻辑契约不变。按组件比较视图引用、字段映射和转换函数，只有发生变化的实现才更新版本。相同实现因外层对象重建而重新传入时，不能重复挂载。换库示例见 [组件注册第 4 节](05-components.md)。

需要增删组件、改变动作或更换服务集合时，新建运行时并显式迁移已校验的状态。不同文档需要不同组件库时，可分别创建运行时。

## 2. 会话与快照

| 会话阶段 | 可接受的操作 | 退出条件 |
| --- | --- | --- |
| 接收输入 | 追加、订阅、修改状态、操作已就绪组件 | 输入结束或销毁 |
| 输入结束 | 订阅、交互、服务回写、切换组件库、重复结束 | 销毁 |
| 已销毁 | 重复销毁为空操作，旧回调静默失效 | 重新打开会创建新的会话标识 |

`getSnapshot()` 返回最近一次已提交的只读结果，包括 `revision`、`inputVersion`、`pending`、`phase`、`tree`、节点键及可用性、`state` 和 `diagnostics`。订阅只接收后续变化，渲染器先读首帧并登记监听。一个批次内的状态、动作可用性和树同时可见。订阅函数返回取消方法。某个订阅者抛错时报告宿主错误并继续通知其他订阅者。

外部 `documentId` 用于标记来源。内部每次 `open` 分配独立的会话标识。即使同一行程同时出现在聊天记录和预览页，二者也不能互相改值或接收对方的地名查询结果。

### 渲染器与会话如何协作

- 渲染器只读取已提交的快照。组件上报事件时，由实例上下文附上节点键和代次。运行时检查当前会话、来源、事件声明和载荷，再决定写入状态或路由动作。控件不能用宿主的 `setState` 绕过来源校验。
- 会话维护节点身份、可用性和逻辑状态。控件焦点、容器尺寸、滚动位置和地图句柄归视图管理。视图短暂卸载只释放自己的资源，重新连接时以最新快照为准。
- 这里的 `Session` 和 `Snapshot` 是进程内接口。将来若需要在不同运行环境之间传递视图数据，另行定义可序列化的字段与版本，见 [平台设计](14-platforms.md)。

## 3. 共享状态

1. 用 `bind` 找到文档内的单个状态键，用组件契约的 `model` 找到读写属性和事件。地图的 `zoom` 与滑块的 `value` 可以绑定同一个键。
2. 第一次绑定使用已存在且有效的会话值。没有会话值时，依次检查组件显式初值和契约默认值。仍无合法初值时该控件保持静态并报告诊断。
3. 已建立的值不因后来的组件、重复解析或更换控件实现被覆盖。后加入的组件若无法表示当前值，仅停用它的状态绑定，其他读写者保持原值。
4. 来自宿主、控件和地图的写入走同一条校验路径。检查事件来源、载荷与参与状态绑定的控件约束。非法值只拒绝本次写入。相同的逻辑值不再分发，防止程序设置地图缩放后形成回写循环。
5. 节点卸载时解除订阅，不因短暂卸载重置文档值。会话销毁时清空状态。持久化策略归宿主决定。

例如用户把 `zoom` 调到 13，随后文档新增一个最大值为 10 的滑块。新滑块显示范围不兼容，原地图和第一个滑块仍显示 13。不得悄悄把共享值截断到 10。

## 4. 从按钮到实例动作

```text
Button.press
  → 读取当前按钮的 action 与 args
  → 在当前会话中查找 travel-map
  → 检查实例代次、就绪状态、动作声明、参数和服务依赖
  → 调用该实例登记的 flyTo
  → 返回成功或局部错误
```

运行时仅接受由渲染器转发的真实交互事件或宿主明确发出的调用。语法树出现动作字符串本身不会触发调用。禁止沿任意对象属性路径查找函数。

- **目标稍后才出现**　按钮显示不可用。目标就绪后自动启用，不排队重放此前的点击。流结束仍找不到目标，报告缺失引用。
- **已知目标没有视图实现**　目标 ID 仍归该节点所有。仅显示静态内容，相关按钮禁用。报告 `UNAVAILABLE_COMPONENT`，不用另一实例代替它，也不追加目标丢失提示。
- **动作名或参数错误**　保留按钮文字，禁用这一动作。不要尝试相似名称，也不调用服务。
- **实例替换**　处理器只对登记时的实例代次有效。旧实例的清理函数只能注销自己的处理器。旧实例返回的异步结果不得改动新实例。
- **动作执行失败**　由目标恢复可用状态并给触发者局部反馈。依赖服务的取消和超时见 [宿主服务](08-services.md)。

## 5. 清理与验收

销毁时先标记会话失效，停止接收事件与调度任务，再取消请求、注销实例动作、解除订阅并释放会话持有的引用。某个清理函数失败不能阻止其余清理。地图和视图自身的资源由各自拥有者释放。

- **M1**　两份文档具有同名状态时互不影响。切换组件库后值不变，无 DOM 环境可完成状态读写。
- **M2**　流中添加新读者只读取最新值。连续写入 13 两次只产生一次有效变化。输入结束后仍可操作。
- **M3**　两张地图只响应各自的按钮。先到按钮、后到地图时不自动执行。销毁后返回的结果和事件都不进入快照。
