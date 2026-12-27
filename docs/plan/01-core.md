# 01 核心协议与组件契约

[模块索引](README.md) · [下一篇：语法适配](02-parser.md)

**要解决的问题**　解析器、模型说明和渲染器需要对「什么是一个滑块」达成一致。宿主通过 `components.Slider` 指定滑块实现，会话通过 `bind` 指向的状态键保存用户调节后的值。首版的核心产物是可独立验证的文档树、契约描述和诊断类型。

## 1. 三类数据分开保存

| 数据 | 典型字段 | 生命周期 | 能否存入文档树 |
| --- | --- | --- | --- |
| 文档语义 | 标题层级、组件名、字面量属性、状态键、动作引用 | 随输入内容变化 | 可以 |
| 解析与匹配信息 | 源码起止位置、节点键、输入版本、诊断 | 每次解析或匹配生成 | 放在旁表 |
| 宿主和会话对象 | Vue 组件、事件函数、状态当前值、网络请求、SDK 实例 | 注册、挂载或会话期间 | 不可以 |

例如 `<Slider bind="zoom" min={0} max={18} />` 在用户把值从 8 调到 12 后，其文档节点完全不变。重放文档默认读宿主初值。需要恢复上次状态时，由宿主另行提供经过校验的 `initialState`。

**跨平台约定**　同一份输入使用相同契约时，换渲染器不改变语义树。标题保留层级，滑块保留逻辑属性。DOM 标签、CSS 选择器、原生视图类名和手势对象都不作为协议必需字段。若以后使用不同语言实现，仍按下面约定的 UTF-16 单位解释源码范围。数据与会话的区别见 [平台设计](14-platforms.md)。

## 2. 语义树

```ts
type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type RangeInSource = { start: number, end: number }

type ComponentNode = {
  type: 'component'
  name: string
  id?: string
  bind?: string
  action?: string
  args?: Record<string, Json>
  props: Record<string, Json>
  children: DocNode[]
}

type DocNode =
  | { type: 'text' | 'inlineCode' | 'inlineMath' | 'math', value: string }
  | { type: 'code', value: string, lang?: string }
  | { type: 'heading', depth: 1 | 2 | 3 | 4 | 5 | 6, children: DocNode[] }
  | { type: 'paragraph' | 'strong' | 'emphasis' | 'blockquote' | 'listItem', children: DocNode[] }
  | { type: 'list', ordered: boolean, start?: number, children: DocNode[] }
  | { type: 'link', url: string, children: DocNode[] }
  | { type: 'break' | 'thematicBreak' }
  | ComponentNode

type DocumentTree = { type: 'root', children: DocNode[] }
```

- `root` 仅出现一次。正文顺序与输入一致。列表直属子项为 `listItem`。段落和标题内只接收允许的行内内容。
- `inlineMath` 和 `math` 分别表示行内与块级公式。`value` 保存去掉定界符后的 TeX 字符串，视图负责数学排版。源码范围包含定界符。
- 源码范围使用原始字符串的 UTF-16 偏移，左闭右开。`source.slice(start, end)` 必须能还原对应片段。内部合并换行时保留原始偏移映射。面向开发者的行列号从 1 开始。
- 适配器先按树路径记录范围，运行时匹配后建立节点键到范围的索引。路径只在本次结果内有效，不能用数组下标保持组件身份。
- 比较两种语法的输出时只比较语义树。保留数组顺序、字符串空格和换行语义。对象键顺序不影响比较。未指定字段省略，显式 `null` 与缺省不同。
- 待定片段、降级原因和临时占位存在于解析结果的旁表。无法恢复的文字以普通文本节点进入文档树。渲染器不得将这些文字再次作为组件输入解析。

完整示例见 [行程期望树](examples/hangzhou.tree.json)。例如按钮的 `action` 和 `args` 与 `props` 平级，因此渲染器可以在传递展示属性之前单独处理动作。

## 3. 契约与实现的边界

建议以一份可序列化的描述同时驱动参数校验、提示生成和文档示例。宿主通过 [组件表](05-components.md) 注册视图。运行时把每个注册项整理成一份 `ComponentContract`，再交给核心模块校验。

以 `components.Map` 为例，注册键提供 `name`，`contract` 提供内容规则、逻辑属性、事件与 `model`。同一项上的 `actions`、`services`、`requires` 进入契约的同名字段。外层 `props` 和 `events` 只做 UI 库名称映射，具体视图和服务函数不进入契约。

| 字段 | 约定 | 示例 |
| --- | --- | --- |
| `name`、`aliases` | 唯一规范名称与显式别名 | `Slider` 对应 `slider` |
| `description`、`examples` | 供开发者参考，模型输入中省略 | 单值缩放控件 |
| `props` | 每个属性的类型、是否必需、上下界、默认值 | `min` 为有限数 |
| `layout` | 标准布局契约内部标记，布局不声明状态、事件、动作或服务 | `Grid`、`Row` |
| `preview` | 宿主声明可在祖先未闭合时展示。仅允许没有模型、事件、动作和服务依赖的本地视图，不向模型导出 | `Card: { component: AppCard, preview: true }` |
| `content` | `none`、`inline` 或 `blocks` | 地图无子内容，卡片接收块 |
| `model` | 单个双向值的属性和事件名称 | `{ prop: 'zoom', event: 'zoomChange' }` |
| `events` | 事件名及其载荷类型 | `zoomChange` 携带 0 到 18 的整数 |
| `actions` | 显式可调用的动作及参数对象 | `flyTo` 接收非空地名 |
| `services`、`requires` | 可调用的服务集合及每项能力的依赖 | 定位需要地名查询，缩放不需要 |

`Shape` 是本文档对类型描述的统称。首版需要字符串、有限数、整数、布尔值、枚举、数组和固定字段对象。支持必填、可选、显式允许空值、数值范围和长度上限。结构体逐层检查字段，不做隐式字符串转数字。默认值在注册时按同一描述校验。标准控件可使用预定义契约，自定义组件可在注册时补充契约。

**命名规则**　首版用稳定的规范组件名，MDC 按注册时生成的短横线小写别名匹配。`id` 和 `bind` 接受字母起始、后接字母、数字、短横线或下划线的单段键。`action` 使用 `实例ID.动作名`，动作名也是单段键。服务名称另有独立命名空间，不能当作动作目标。重复别名在注册阶段报告冲突，避免后加载的组件改变已有文档含义。

## 4. 校验顺序与失败处理

1. 注册时检查名称、别名、属性默认值与目标事件是否存在。`model` 两侧类型必须能表示同一种逻辑值。声明的依赖必须出现在 `services` 内。
2. 解析时检查字面量，提取保留字段。未知组件仍保留来源位置和可读内容，以便局部回退。
3. 运行时根据当前能力验证属性与引用。区分声明错误、文档输入错误和暂未就绪的目标。存疑的值不写入共享状态。
4. 服务返回或控件回写时再校验一次。诊断格式见 [局部容错](11-recovery.md)。模型说明只读取已验证、可公开的契约。

## 5. M0 验收

- 给 [两份行程输入](examples/README.md) 做独立解析，结果与手写期望树深度相等。树经 JSON 往返不丢字段。
- 对含表情、中文和 CRLF 的文档检查 `slice`，能准确取到故障属性。切换语法不要求两份源码偏移相等。
- 在没有浏览器全局对象、Vue 和地图 SDK 的环境中加载核心模块。运行契约测试时不挂载组件、不请求服务。
- 重复别名、默认值越界、`model` 引用不存在的事件分别给出指向声明字段的错误。已有注册表保持可用。
