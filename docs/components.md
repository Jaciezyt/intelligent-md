# 组件注册、契约与 UI 库适配

[快速上手](getting-started.md) · [流式与容错](streaming.md) · [动作、服务与模型接入](actions-services.md) · [官方套件](kits.md) · [API 参考](api.md)

`intelligent-md` 通过一张 `components` 注册表把文档中的声明式标签映射到宿主真实组件。无论是原生 HTML 标签、Element Plus / Reka UI / AstraFoundry / Radix / Ant Design 等第三方组件库，还是自定义组合视图，都通过同一套契约接入。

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
  component: unknown                         // 视图组件、原生标签名，或 null
  contract?: Omit<ComponentContract, 'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'>
  props?: Record<string, string>             // 逻辑 prop 名 → 目标组件 prop 名
  events?: Record<string, string>            // 逻辑 event 名 → 目标组件事件/回调名
  encode?: Record<string, (v: unknown) => unknown> // 逻辑值 → 目标组件输入值
  decode?: Record<string, (v: unknown) => unknown> // 目标组件事件载荷 → 逻辑事件值
  preview?: PreviewConfig | false            // 流式预览策略（无外部副作用的组件默认 true）
  skeleton?: boolean | Component             // 待定占位骨架（false 可关闭渲染器级默认骨架）
  fallback?: string | ((props: Readonly<Record<string, Json>>, content: string) => string)
  actions?: Record<string, Shape>            // 声明实例可接收的动作与参数结构
  services?: readonly string[]               // 声明组件允许调用的服务名
  requires?: {                               // 声明属性或动作依赖的服务权限
    props?: Record<string, readonly string[]>
    actions?: Record<string, readonly string[]>
  }
}
```

> [!IMPORTANT] 名称保留规则
> `id`、`bind`、`action`、`args` 由运行时保留，不可作为 `contract.props` 字段名。在文档中书写 HTML 原生保留标签名（如 `<textarea>`）会被 Markdown 扫描器按原始 HTML 处理，建议改用带前缀的组件名（如 `AstraTextarea`、`ElInput`）。

---

## 3. 定义 `contract` 与 `Shape` 类型系统

`contract` 是纯 JSON 结构，同时驱动解析校验、状态边界校验和 `generatePrompt()` 导出：

```ts
const ProgressRegistration: Registration = {
  component: MyProgress,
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
| `'inline'` | 单段行内文案（如按钮、徽标、复选框、提示） | 仅允许单段行内文本、强调、行内代码、行内公式与换行；内嵌链接与嵌套控件会被降级为纯文本 |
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

## 3.5 编译期自动生成契约（`@intelligent-md/compiler`）

如果不希望为每个自定义组件或第三方组件手写 `contract`，可以启用编译期自动提取插件 `@intelligent-md/compiler/vite`。插件在构建/开发编译期静态扫描 `createIntelligentMD({ components })` 与 `replaceComponents(...)`，对**未填写 `contract` 且非内置标准/布局标签**的组件，自动根据 TypeScript 类型与插槽声明注入纯 JSON 契约（并在 HMR 时随组件源码更新）：

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { intelligentMDContracts } from '@intelligent-md/compiler/vite'

export default defineConfig({
  plugins: [
    intelligentMDContracts({
      onUnavailable: 'warn' // 'warn' | 'error' | 'silent'
    })
  ]
})
```

启用后即可直接省略 `contract`：

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import MetricCard from './MetricCard.vue'
import { TagPill } from './TagPill.tsx'

export const runtime = createIntelligentMD({
  components: { MetricCard, TagPill }
})
```

### 支持的提取规则
- **Vue 3 SFC（`.vue`）**：支持 `<script setup lang="ts">` 的 `defineProps<T>()`、`withDefaults(...)`、解构默认值、`defineSlots<T>()`、`defineEmits<T>()`、`defineModel<T>()`、`<template>` 中 `<slot>` 扫描、以及 `<script lang="ts">` 的 `defineComponent(...)`。
- **Vue `.ts` / `.d.ts` 组件**：支持 `defineComponent(...)`、Element Plus、Reka UI（含 Volar 泛型 `.d.ts`），自动过滤 Vue 内部属性（`class`/`style`/`key`/`ref`/`onVnode*`）。
- **React `.tsx` / `.d.ts` 组件**：支持函数组件、`forwardRef`、`memo`、类组件，按 `children` 类型推导 `content`（纯字符串/数字 → `'inline'`，其余非空元素 → `'blocks'`，无 `children` 或 void HTML 元素 → `'none'`），并自动过滤 `@types/react` / DOM 继承属性。
- **JSDoc 补充注解**：
  - 组件级：`@imd-content none | inline | blocks` 显式覆盖内容边界；摘要文案自动填入 `contract.description`。
  - 属性级：`@imd-integer`、`@imd-min <n>`、`@imd-max <n>`、`@imd-min-length <n>`、`@imd-max-length <n>`、`@imd-ignore`。

### 不可用与部分缺失时的提示策略
- **未启用编译插件直接运行**：运行时 `createIntelligentMD` 抛出 `ContractError`，明确提示补充显式 `contract` 或启用 `@intelligent-md/compiler/vite`。
- **编译期无法静态分析**：遇到 `component: null`、原生 HTML 标签（如 `'div'`）、无类型 JS 组件（`any`/`unknown`）、计算属性键、无法验证的展开 `...spread`、动态 `components` 变量、或不支持的 SFC 语法（如 `<script src="...">`）时，插件按 `onUnavailable`（默认 `'warn'`，CI 可设为 `'error'`）输出带文件与行列号的诊断提示（`CONTRACT_UNAVAILABLE` / `SPREAD_UNAVAILABLE` / `DYNAMIC_KEY_UNAVAILABLE` / `SFC_UNAVAILABLE`）。
- **部分信息不可表达**：跳过运行时保留字（`id`/`bind`/`action`/`args` → `RESERVED_PROP_SKIPPED`）、非 JSON 类型属性（`UNSUPPORTED_PROP_TYPE`）、具名插槽（`NAMED_SLOTS_IGNORED`）、无法判定的插槽（`SLOTS_INDETERMINATE`，按 `defaultContent` 兜底）、非 JSON 事件载荷（`EVENT_NOT_SERIALIZABLE`）或未标注类型的 `encode`/`decode`（`CONVERTER_UNTYPED`）时，均会输出对应诊断提示（可通过 `warnPartial: false` 关闭部分警告）。

---

## 4. 适配第三方 UI 库（字段映射与转换器）

当目标 UI 库的 prop 名、事件名或数据格式与文档契约不一致时，无需额外包装组件，直接通过 `props`、`events`、`encode`、`decode` 映射即可。

### Vue 3 示例（Reka UI 数组滑块 & Element Plus 滑块）

```ts
import { ElSlider } from 'element-plus'

// Element Plus：v-model 使用 modelValue / update:modelValue
const elementSlider = {
  component: ElSlider,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' }
}

// Reka UI：单滑块使用 [number] 数组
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
```

### React 示例（Base UI / `@astrafoundry/design` 与原生 `<input>`）

`@intelligent-md/react` 对 `events` 映射同时支持逻辑事件名（`click`、`valueChange`）和 React 回调名（`onClick`、`onValueChange`），未映射的逻辑事件 `foo` 自动转为 `onFoo`：

```tsx
import type { ChangeEvent } from 'react'
import { Button, Input, Slider } from '@astrafoundry/design/ui'

const components = {
  Button: { component: Button, events: { press: 'onClick' } },
  Slider: {
    component: Slider,
    props: { label: 'aria-label' },
    events: { change: 'onValueChange' },
    decode: { change: (val: unknown) => Array.isArray(val) ? val[0] : val }
  },
  Input: {
    component: Input,
    contract: {
      content: 'none',
      props: {
        value: { type: 'string', default: '' },
        label: { type: 'string' },
        placeholder: { type: 'string' }
      },
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'string' } }
    },
    props: { label: 'aria-label' },
    events: { change: 'onChange' },
    decode: { change: (e: ChangeEvent<HTMLInputElement>) => e.target.value }
  }
}
```

> [!WARNING]
> 任何 `encode` 抛出异常都会触发局部回退并报告 `INVALID_CONVERSION`（可通过「重试」恢复）；`decode` 抛出异常则忽略该次事件并报告 `INVALID_CONVERSION`，随后收到合法事件时自动解除。

---

## 5. 内置布局（`layouts`）

`createIntelligentMD()` 默认内置 6 个纯展示布局组件，由渲染器直接输出响应式 Flex / Grid 样式，无需额外 UI 库依赖。如需完全由宿主 UI 库接管排版（如 Element Plus 的 `ElRow`/`ElCol`），可传 `layouts: false` 关闭，或在 `components` 中注册同名组件覆写。

| 标签 | MDX 小写别名 | `content` | 属性与默认值 |
| --- | --- | --- | --- |
| `Stack` | `<stack>` | `'blocks'` | `gap='md'`, `align='stretch'`, `justify='start'` |
| `Row` | `<row>` | `'blocks'` | `gap='md'`, `align='center'`, `justify='start'`, `wrap=true` |
| `Grid` | `<grid>` | `'blocks'` | `gap='md'`, `columns=1`（整数 `1..6`，窄屏按 `16rem` 最小轨宽自动折列） |
| `Box` | `<box>` | `'blocks'` | `padding='none'`, `width='auto'`（`'auto' \| 'full' \| 'fit'`） |
| `Spacer` | `<spacer />` | `'none'` | `size='none'` |
| `Divider` | `<divider />` | `'none'` | 无 |

间距枚举 `gap` / `padding` / `size` 取值为 `'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`（对应 `0px`、`0.25rem`、`0.5rem`、`1rem`、`1.5rem`、`2rem`）。`align` 取 `'start' | 'center' | 'end' | 'stretch'`；`justify` 取 `'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'`。

```mdx live title="内置响应式布局实时预览"
<Grid columns={2} gap="md">
<Card title="进度与滑块">
<ProgressBar label="完成度" bind="layoutDemo" value={68} tone="result" />
<Slider label="拖动调节" bind="layoutDemo" />
</Card>
<Card title="表单原语">
<Switch checked={true}>启用流式预览</Switch>
<Checkbox checked={true}>保留局部状态</Checkbox>
<TextField label="备注" placeholder="输入任意内容测试交互…" />
</Card>
</Grid>
```

---

## 6. 自定义 View 与 `useComponents`

复杂视图（例如带参数滑块的函数图、带状态栏和重试按钮的地图）可以复用宿主的控件和内置布局，而无需把内部辅助控件暴露给大模型提示词。

### 控件解析优先级
1. `useComponents(overrides)` 中本次调用的显式覆盖
2. 渲染器 `<IntelligentMarkdown ui={ui} />`（Vue：`:ui="ui"`）传入的私有控件表（**不进入文档契约和 `generatePrompt()`**）
3. `createIntelligentMD({ components })` 的注册表及已启用的内置布局

### React 自定义 View 示例

```tsx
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

### Vue 3 自定义 View 示例

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useComponents } from '@intelligent-md/vue'

defineProps<{ sample: string }>()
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

宿主渲染时传入私有 `ui`（例如 `ui = { Text: 'span' }`）：
- 在 React 中：`<IntelligentMarkdown session={session} ui={ui} />`
- 在 Vue 中：`<IntelligentMarkdown :session="session" :ui="ui" />`

通过 `useComponents()` 解构出的包装控件会自动复用注册项中的 `props` / `events` / `encode` / `decode` 映射，并且在宿主热换库后无缝切换到新实现，同时丢弃旧实现的过时回调。

---

## 7. 运行时热换库（`replaceComponents`）

调用 `runtime.replaceComponents(nextComponents)` 可在保留文档树、共享状态、其他未变更组件实例和当前键盘焦点的前提下，热替换任意组件的实现：

```ts
runtime.replaceComponents({
  ...baseComponents,
  Slider: nextSliderRegistration
})
```

约束说明：
- 必须传入**完整的组件表**，且名称集合与各组件的逻辑 `contract` 必须保持一致（否则原子失败并抛出 `ContractError`，保留旧表不变）。
- 可以更改 `component`、`props`、`events`、`encode`、`decode`、`fallback`、`skeleton`。
- 未发生变化的注册项保持原引用与原版本，对应组件（如地图、图表）不会卸载重建；被替换的组件在更新后会尝试恢复原聚焦状态。

---

## 8. 降级显示（`fallback`）与多语言文案（`messages`）

- **组件级降级**：当组件注册为 `component: null`（用于识别历史文档中的标签但不提供视图）或渲染失败时，优先调用注册项的 `fallback`（字符串或 `(props, content) => string` 函数）：

```ts
Weather: {
  component: null,
  contract: { content: 'none', props: { city: { type: 'string' } } },
  fallback: props => typeof props.city === 'string' ? `天气：${props.city}` : '天气不可用'
}
```

- **渲染器文案覆盖**：`<IntelligentMarkdown>` 接收可选的 `messages`（默认英文），支持字符串或 `(name: string) => string`：

```ts
const messages = {
  componentUnavailable: (name: string) => `${name} 暂不可用`,
  controlUnavailable: (name: string) => `${name} 渲染异常`,
  retry: '重试',
  loading: (name: string) => `正在加载 ${name}…`
}
```
