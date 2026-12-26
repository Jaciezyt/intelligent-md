# 05 组件注册与 UI 库复用

[模块索引](README.md) · [运行时](04-runtime.md) · [Vue 渲染器](06-vue.md) · [组件动作](07-component-actions.md)

**一个名称对应一个组件。** 宿主把已有控件放进 `components`，文档就能按名称使用。卡片、滑块、地图都走这个入口。`bind` 只表示组件读写的会话状态。

## 1. 从最简单的接入开始

```ts
const runtime = createIntelligentMD({
  components: {
    Card: AppCard,
    Button: AppButton,
    Slider: AppSlider
  }
})
```

这里假设控件符合标准契约。`AppButton` 发出 `press`，`AppSlider` 接收 `value` 并发出 `change`。如果按钮只发出 `click`，把该项写为 `Button: { component: AppButton, events: { press: 'click' } }` 即可。没有外部查询时省略 `services`。

| 想改的内容 | 改哪里 | 其余部分保持什么 |
| --- | --- | --- |
| 把滑块换成另一家 UI 库的控件 | 宿主的 `components.Slider` | 文档标签名与当前状态 |
| 将滑块从地图缩放改为控制音量 | 文档中的 `bind="volume"` 及相应取值范围 | 同一个滑块实现 |
| 让一个按钮操作指定地图 | 按钮的 `action` 与目标地图的 `id` | 按钮实现 |
| 更换地名查询供应商 | 顶层 `services.geocode` | 地图注册项、按钮和文档 |

## 2. 同一个滑块使用两套组件库

```ts
const elementSlider = {
  component: ElSlider,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' }
}

const rekaSlider = {
  component: AppRekaSlider,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change(xs: unknown) {
      if (!Array.isArray(xs) || xs.length !== 1 || !Number.isFinite(xs[0])) {
        throw new TypeError('Expected a single numeric slider value')
      }
      return xs[0]
    }
  }
}
```

映射表左侧始终是逻辑名称，右侧是目标库名称。契约中允许且同名的属性和事件无需重复写。`AppRekaSlider` 是宿主组合的单滑块，内部包含轨道、范围和手柄。多个手柄应声明独立的范围控件，避免只取首项造成数据丢失。

当文档写 `<Slider bind="zoom" min={0} max={18} />` 时，有两步转换。

1. 会话按 `bind` 取到 `zoom = 12`。滑块契约的 `model.prop` 为 `value`。渲染器按 `encode.value` 转成 `[12]`，交给库的 `modelValue`。
2. 用户拖动后，库发出 `update:modelValue([13])`。渲染器按 `events` 找到 `change`，通过 `decode.change` 得到数字 13。运行时校验事件来源、模型类型和范围，再更新 `zoom`。地图收到 13，文档树保持不变。

换库只改变两端的属性名、事件名和数据形状。反复写入 13 不再派发。空数组、越界值、旧实例事件或转换异常都不能覆盖上一次有效值。转换错误只影响当前控件，处理规则见 [局部容错](11-recovery.md)。

## 3. 注册项的字段

| 字段 | 用途 | 使用条件 |
| --- | --- | --- |
| `component` | 本平台的视图、包装组件或框架支持的渲染函数 | 对象写法必须显式提供，`null` 表示仅保留契约 |
| `contract` | 描述逻辑属性、事件、默认内容、`model` 和可公开的说明 | 标准组件可省略，自定义名称需要提供 |
| `props`、`events` | 从已声明的逻辑字段名映射到控件字段名 | 名称有差异时使用 |
| `encode`、`decode` | 按逻辑属性名编码，按逻辑事件名解码 | 值形状有差异时使用 |
| `actions` | 动作名到参数对象类型的映射 | 允许其他节点调用当前实例时使用 |
| `services`、`requires` | 本组件申请的服务名列表和各项功能的服务依赖 | 调用宿主服务时使用 |

**避免字段歧义**　`contract.props` 与 `contract.events` 的值是类型描述。注册项外层的 `props` 与 `events` 的值是库字段名。`actions`、`services`、`requires` 只写在注册项外层。`name` 取注册表的键。地图的完整写法见 [总计划第 3 节](PLAN.md)。

**识别简写**　指定自有字段 `component` 的对象按注册项处理，其他值按直接提供的视图处理。不能仅凭 `props`、`render` 或 `setup` 判断一个对象是配置，因为框架组件本身也可能具有这些字段。视图本身含 `component` 字段时，显式写成 `{ component: MyView }`。

**生成契约**　先从标准控件定义或自定义 `contract` 取得逻辑描述，再加入名称、动作、服务名和依赖，按 [核心协议](01-core.md) 生成 `ComponentContract`。映射只能引用契约中存在的字段。运行时只把可序列化的契约交给解析器。真实组件、转换函数和 SDK 句柄留在宿主侧。

以下示例展示如何从 [地图注册项](PLAN.md) 提取解析器需要的字段。标准控件的简写先补齐默认契约，后续步骤相同。

```ts
const mapContract: ComponentContract = {
  name: 'Map',
  ...mapComponent.contract,
  actions: mapComponent.actions,
  services: mapComponent.services,
  requires: mapComponent.requires
}
```

运行时负责完成这一步。宿主只写一次 `components.Map`，无需再向解析器手动注册地图。

## 4. 包装控件与运行时换库

需要组合多个子组件、转换插槽或处理平台特有的交互时，宿主可以把包装组件直接作为 `component`。例如 `AppRekaSlider` 负责轨道、手柄、可访问名称和键盘操作，注册项负责数组转换。若包装组件已收发数字，就移除数组转换器。视图可保存拖动过程中的临时位置，提交后的逻辑值始终取自会话。

```ts
const components = {
  Card: AppCard,
  Button: { component: AppButton, events: { press: 'click' } },
  Slider: elementSlider,
  Map: mapComponent
}

const tour = createIntelligentMD({ components, services: { geocode } })
tour.replaceComponents({ ...components, Slider: rekaSlider })
```

`replaceComponents` 接收完整的下一张组件表。这里保留地图注册项和服务，只替换滑块。运行时校验全部候选项后一次提交，只有实现发生变化的组件需要更新视图版本。失败时保留原表。地图的实例、监听器和初始查询均不重建。改变组件集合或逻辑契约时按 [运行时规则](04-runtime.md) 创建新运行时。

组件仅接收允许的展示数据、子内容和渲染器提供的处理函数。`id`、`bind`、`action`、`args` 由运行时解释，不能把整份文档属性直接展开到 DOM。

## 5. M1 验收

- 直接传控件和显式写 `{ component: AppSlider }` 得到相同的逻辑契约。包含 `props` 和 `setup` 的 Vue 组件仍可直接注册。
- 两套实现都能用键盘把 8 调到 9。换库后显示 9，继续调到 10，会话中始终保存数字。
- 注入空数组、非法映射和抛错转换器。注册失败保留旧表，事件解码失败保留旧值，邻近控件仍可用。
- 只使用 `Card` 和 `Button` 的工程不需要地图 SDK 或任何查询服务。M3 再通过 [演示应用](12-playground.md) 检查地图与滑块联动。
- 将来接入其他框架时，按 [平台设计](14-platforms.md) 复用文档和逻辑契约，提供对应渲染器与控件实现。
