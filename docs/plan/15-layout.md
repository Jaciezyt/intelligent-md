# 15 内置布局

[模块索引](README.md) · [组件注册](05-components.md) · [Vue 渲染](06-vue.md) · [模型输入](10-prompt.md)

## 1. 从文档使用

`createIntelligentMD()` 默认注册六个布局组件。布局可以放在任何接受块级子内容的组件内，层级由默认插槽决定。下例无需注册 UI 库。组件标签从行首开始，独占一行。

```mdx
<Grid columns={2} gap="md">
<Box padding="sm">
### 上午
断桥
</Box>
<Box padding="sm">
### 午后
曲院风荷
</Box>
</Grid>
```

```mdc
::grid{:columns="2" gap="md"}
:::box{padding="sm"}
### 上午
断桥
:::
:::box{padding="sm"}
### 午后
曲院风荷
:::
::
```

MDC 最外层使用两个冒号，每深入一层多一个，结束行与对应开始行的冒号数相同。数字、布尔值和对象需要使用冒号属性。完整的 [MDX](examples/layout.mdx) 和 [MDC](examples/layout.mdc) 行程还使用宿主注册的 `Slider`。

## 2. 组件与属性

| 标签 | 内容 | 可选属性与默认值 |
| --- | --- | --- |
| `Stack` | 垂直排列块 | `gap="md"`、`align="stretch"`、`justify="start"` |
| `Row` | 水平排列块 | `gap="md"`、`align="center"`、`justify="start"`、`wrap={true}` |
| `Grid` | 顺序填充网格 | `columns={1}` 取 1 到 6 的整数，`gap="md"` |
| `Box` | 包裹一组块 | `padding="none"`，`width` 取 `auto`（默认）、`full` 或 `fit` |
| `Spacer` | 无子内容 | `size="none"` 指定最小尺寸，在 Row 和 Stack 里填充剩余空间 |
| `Divider` | 无子内容 | 无属性，Web 使用水平分隔线 |

- `gap`、`padding`、`size` 共用 `none / xs / sm / md / lg / xl`，Vue 默认对应 0、0.25、0.5、1、1.5、2 rem。
- `align` 控制交叉轴，取 `start / center / end / stretch`。`justify` 控制主轴，取 `start / center / end / between / around / evenly`。
- `columns` 是允许的最大列数。Vue 按容器实际宽度和间距自动减少列数，每列尽量保留 16 rem。容器更窄时单列占满可用宽度。改变宽度只触发浏览器重排，子组件保留焦点和状态。
- 一个直接子块占一个网格单元。把标题、段落与滑块放进同一个 `Stack` 或 `Box` 可以让它们同列。按源码顺序阅读和键盘导航。

## 3. 宿主替换与平台边界

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'

const runtime = createIntelligentMD({ components: { Grid: AppGrid, Slider: AppSlider } })
runtime.replaceComponents({ Slider: AppSlider }) // 恢复默认 Grid
const minimal = createIntelligentMD({ layouts: false, components: { Slider: AppSlider } })
```

`components.Grid` 可以直接接收已有视图或使用字段映射。保留标准契约时，视图接收经过校验的列数和间距，需渲染默认插槽。自定义契约和显式别名优先，例如已有组件使用 `grid` 别名时不会再注入同名布局。`layouts: false` 关闭自动注册，显式注册仍有效。`replaceComponents` 仍要求整张表的逻辑契约不变。

[运行时](../../packages/runtime/src/layouts.ts) 管理属性和类型，[Vue](../../packages/vue/src/layout.ts) 负责尺寸和排版。内置布局不会创建 SDK 或服务实例。文档中不接受任意 CSS 或类名，其他平台可按同一契约映射到自己的排版机制。

## 4. 容错与流式边界

- 合法容器中越界的列数降为一列，非法间距回到默认值。未声明的展示属性只记录诊断并丢弃，重复属性保留第一项。其他自定义组件仍使用原契约的校验规则。
- 已知布局组件的视图缺失或渲染失败时，Vue 按原顺序呈现子内容。未注册的未知标签继续按[局部容错](11-recovery.md)处理。
- `Stack`、`Grid`、`Row` 和 `Box` 在开始标记与属性通过校验后即可展示收到的段落、公式和嵌套布局。MDX 还接受标准布局的小写别名，如 `<stack>` 和 `</stack>`。闭合时按原始位置复用子组件。
- 自定义块容器通过 `Card: { component: AppCard, preview: true }` 加入预览。已完整到达的本地展示组件可提前使用，状态绑定、动作和服务等到全部父容器闭合后启用。详见[流式规则](03-streaming.md)和[多层布局示例](examples/layout.mdx)。
- 使用 `pnpm run check` 核对双格式语义树、属性恢复、换库与权限过滤。`pnpm run test:browser` 在宽窄视口检查列数、焦点和数值。运行 `pnpm run dev`，选择「内置布局」可查看完整行程。
