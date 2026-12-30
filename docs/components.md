# 组件注册、契约与 UI 库适配

[快速上手](getting-started.md) · [UI 预设](presets.md) · [编译期契约](compiler.md) · [内置布局与 Markdown](markdown.md) · [流式与容错](streaming.md) · [API 参考](api.md)

`intelligent-md` 通过一张 `components` 注册表把文档中的声明式标签映射到宿主真实组件。无论是原生 HTML 标签、Element Plus / Reka UI / AstraFoundry / Radix / Ant Design 等第三方组件库，还是自定义组合视图，都通过同一套契约接入。

> [!TIP]
> 内置响应式布局（`layouts`）与原生 Markdown 元素路由（`markdown`）已独立整理至[内置布局、Markdown 方言与元素路由](markdown.md)。

---

## 1. 标准内置契约

以下三个常用标签已有内置逻辑契约，宿主只需提供视图（及必要的字段/事件映射），无需重复编写 `contract`：

| 标签名 | `content` | `model` | 内置 `props` 与默认值 | 内置 `events` |
| --- | --- | --- | --- | --- |
| `Card` | `'blocks'` | 无 | `title?: string` | 无 |
| `Button` | `'inline'` | 无 | 无 | `press: {}` |
| `Slider` | `'none'` | `{ prop: 'value', event: 'change' }` | `value=0`, `label?`, `min=0`, `max=100`, `step=1` | `change: number` |

> [!NOTE]
> 若显式提供了 `contract`，则以自定义契约为准，完全覆盖内置契约。

---

## 2. 注册项（`Registration`）完整结构

向 `createIntelligentMD({ components })` 传入的每一项都可以是：
- **简写形式**：直接传组件对象/函数、原生标签名（如 `'div'`、`'button'`），或 `null`（仅识别语法并走降级展示）。
- **完整对象（`Registration`）**：

```ts
type Registration = {
  component: unknown // 视图组件、原生标签名，或 null
  contract?: Omit<ComponentContract, 'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'>
  props?: Record<string, string>                  // 逻辑 prop 名 → 目标组件 prop 名
  events?: Record<string, string>                 // 逻辑 event 名 → 目标组件事件/回调名
  encode?: Record<string, (v: unknown) => unknown> // 逻辑值 → 目标组件输入值
  decode?: Record<string, (v: unknown) => unknown> // 目标组件事件载荷 → 逻辑事件值
  preview?: PreviewConfig | false                 // 流式预览策略（无外部副作用时默认 true）
  skeleton?: boolean | Component                  // 待定占位骨架（false 关闭默认骨架）
  fallback?: string | ((props: Readonly<Record<string, Json>>, content: string) => string)
  actions?: Record<string, Shape>                 // 实例可接收的动作与参数结构
  services?: readonly string[]                    // 允许调用的服务名
  requires?: { props?: Record<string, readonly string[]>; actions?: Record<string, readonly string[]> }
}
```

> [!IMPORTANT] 名称保留规则
> `id`、`bind`、`action`、`args` 由运行时保留，不可作为 `contract.props` 字段名。在文档中书写 HTML 原生保留标签名（如 `<input>`、`<textarea>`、`<progress>`）会被 Markdown 扫描器按原始 HTML 处理，建议使用语义化组件名（如 `TextField`、`ProgressBar`）。

---

## 3. 定义 `contract` 与 `Shape` 类型系统

`contract` 是纯 JSON 结构，同时驱动解析校验、状态边界校验和 `generatePrompt()` 导出；如果希望由 TypeScript 类型自动生成，可启用[编译期契约提取（Compiler）](compiler.md)：

```ts
const ProgressBarRegistration: Registration = {
  component: MyProgressBar,
  contract: {
    content: 'none', // 'none' | 'inline' | 'blocks'
    props: {
      label: { type: 'string', maxLength: 80 },
      value: { type: 'number', min: 0, max: 100, default: 0 },
      tone: { type: 'enum', values: ['neutral', 'success', 'danger', 'info'], default: 'info' }
    },
    model: { prop: 'value', event: 'change' },
    events: { change: { type: 'number', min: 0, max: 100 } }
  }
}
```

### `content` 内容边界

| 取值 | 含义 | 渲染器保障 |
| --- | --- | --- |
| `'none'` | 叶子组件，不接受子内容 | 传入子内容会报 `INVALID_CONTENT`；不传默认插槽 / `children` |
| `'inline'` | 单段行内文案（如按钮、徽标、复选框） | 仅允许单段行内文本、强调、行内代码、行内公式与换行；内嵌链接与嵌套控件会被降级为纯文本 |
| `'blocks'` | 块级容器（如卡片、布局、折叠面板） | 递归渲染标题、段落、列表、代码块、公式及合法子组件 |

### 支持的 `Shape` 类型

所有类型均支持可选公共字段：`required?: boolean`、`nullable?: boolean`、`default?: Json`。

| `type` | 专有约束字段 | 说明 |
| --- | --- | --- |
| `'string'` | `minLength?`, `maxLength?` | UTF-16 长度约束 |
| `'number'` | `min?`, `max?` | 仅接受有限数（拒绝 `NaN` / `Infinity`） |
| `'integer'` | `min?`, `max?` | 仅接受安全整数 |
| `'boolean'` | 无 | 布尔值 |
| `'enum'` | `values: readonly (string \| number \| boolean)[]` | 枚举字面量白名单 |
| `'array'` | `items: Shape`, `minLength?`, `maxLength?` | 递归校验元素类型（最大嵌套深度受限） |
| `'object'` | `fields: Record<string, Shape>` | 严格按声明字段校验，拒绝未声明的多余键 |

---

## 4. 适配第三方 UI 库（字段映射与转换器）

当目标 UI 库的 prop 名、事件名或数据格式与文档契约不一致时，无需额外包装组件，直接通过 `props`、`events`、`encode`、`decode` 映射即可（常见组件库也可直接使用[官方预设](presets.md)提供的开箱映射）。

### 适配示例（Vue 3 Reka 滑块 & React `TextField`）

`@intelligent-md/react` 对 `events` 同时支持逻辑事件名与 React 回调名（未映射事件 `foo` 自动转为 `onFoo`）：

```ts
// Vue 3：Reka UI 单滑块使用 [number] 数组
const rekaSlider = {
  component: RekaSliderRoot,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change: (arr: unknown) => {
      if (!Array.isArray(arr) || arr.length !== 1 || typeof arr[0] !== 'number') {
        throw new TypeError('expected single-number tuple')
      }
      return arr[0]
    }
  }
}

// React：@astrafoundry/design Input 适配为 TextField
const TextField = {
  component: Input,
  contract: {
    content: 'none',
    props: { value: { type: 'string', default: '' }, label: { type: 'string' }, placeholder: { type: 'string' } },
    model: { prop: 'value', event: 'change' },
    events: { change: { type: 'string' } }
  },
  props: { label: 'aria-label' },
  events: { change: 'onChange' },
  decode: { change: (e: ChangeEvent<HTMLInputElement>) => e.target.value }
}
```

> [!WARNING]
> 任何 `encode` 抛出异常都会触发局部回退并报告 `INVALID_CONVERSION`（可通过「重试」恢复）；`decode` 抛出异常则忽略该次事件并报告 `INVALID_CONVERSION`，随后收到合法事件时自动解除。

---

## 5. 自定义 View 与 `useComponents`

复杂视图可以复用宿主的控件和内置布局，而无需把内部辅助控件暴露给大模型。解析优先级依次为：① `useComponents(overrides)` 显式覆盖 → ② `<IntelligentMarkdown ui={ui} />`（Vue：`:ui="ui"`）私有控件表（**不进入文档契约和 `generatePrompt()`**）→ ③ `createIntelligentMD({ components })` 与已启用的内置布局。

### React / Vue 示例

```tsx
// React (@intelligent-md/react)
import { useState } from 'react'
import { useComponents } from '@intelligent-md/react'

export function TypeSample({ sample }: { sample: string }) {
  const { Stack, Row, Text, Slider, Button } = useComponents()
  const [size, setSize] = useState(16)
  return (
    <Stack gap="sm">
      <Text style={{ fontSize: size + 'px' }}>{sample}</Text>
      <Row justify="between">
        <Slider value={size} onChange={v => setSize(v as number)} label="字号" min={12} max={32} step={1} />
        <Button onPress={() => setSize(16)}>复位</Button>
      </Row>
    </Stack>
  )
}
```

```vue
<!-- Vue 3 (@intelligent-md/vue) -->
<script setup lang="ts">
import { ref } from 'vue'
import { useComponents } from '@intelligent-md/vue'
const { sample } = defineProps<{ sample: string }>()
const { Stack, Row, Text, Slider, Button } = useComponents()
const size = ref(16)
</script>
<template>
  <Stack gap="sm">
    <Text :style="{ fontSize: size + 'px' }">{{ sample }}</Text>
    <Row justify="between">
      <Slider v-model="size" label="字号" :min="12" :max="32" :step="1" />
      <Button @press="size = 16">复位</Button>
    </Row>
  </Stack>
</template>
```

---

## 6. 运行时热换库（`replaceComponents`）

调用 `runtime.replaceComponents(nextComponents)` 可在保留文档树、共享状态、未变更组件实例和当前键盘焦点的前提下，热替换任意组件实现：

```ts
runtime.replaceComponents({
  ...baseComponents,
  Slider: nextSliderRegistration
})
```

- 必须传入**完整的组件表**，且名称集合与各组件的逻辑 `contract` 必须保持一致（否则原子失败并抛出 `ContractError`，保留旧表不变）。
- 可以更改 `component`、`props`、`events`、`encode`、`decode`、`fallback`、`skeleton`；未变更项保持原引用不会卸载重建，被替换组件在更新后会尝试恢复原聚焦状态。

---

## 7. 降级显示（`fallback`）与多语言文案（`messages`）

- **组件级降级**：当组件注册为 `component: null` 或渲染失败时，优先调用注册项的 `fallback`（字符串或 `(props, content) => string` 函数）：

```ts
Weather: {
  component: null,
  contract: { content: 'none', props: { city: { type: 'string' } } },
  fallback: props => typeof props.city === 'string' ? `天气：${props.city}` : '天气不可用'
}
```

- **渲染器文案覆盖**：`<IntelligentMarkdown>` 接收可选的 `messages`（默认英文），支持字符串或 `(name: string) => string`：`componentUnavailable`、`controlUnavailable`、`retry`、`loading`。
