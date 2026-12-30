# 编译期契约提取（Compiler）

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [UI 预设](presets.md) · [API 参考](api.md)

如果不希望为每个自定义组件或第三方组件手写 `contract`，可以启用 `@intelligent-md/compiler`。它在编译期静态扫描 `createIntelligentMD({ components })` 与 `replaceComponents(...)`，对**未填写 `contract` 且非内置标准/布局标签**的组件，根据 TypeScript 类型与插槽声明自动注入纯 JSON `contract`（以及受控 `v-model` / 回调的 `events` 映射）。

---

## 1. Vite 插件（`intelligentMDContracts`）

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

启用后即可在注册表中直接省略 `contract`（并在 HMR 时随组件源码改动自动重新提取与刷新）：

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import MetricCard from './MetricCard.vue'
import { TagPill } from './TagPill.tsx'

export const runtime = createIntelligentMD({
  components: { MetricCard, TagPill }
})
```

### 全部配置项（`VitePluginOptions`）

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `tsconfig` | `string` | 自动探测 | 显式指定 `tsconfig.json` 路径；省略时从 `root` 向上查找 |
| `root` | `string` | `config.root` / `process.cwd()` | 项目根目录，用于查找 `tsconfig.json` 与解析相对路径 |
| `onUnavailable` | `'warn' \| 'error' \| 'silent'` | `'warn'` | 遇到无法静态提取的组件时的处理策略（CI 建议设 `'error'`） |
| `defaultContent` | `'none' \| 'inline' \| 'blocks'` | `'none'` | 无法确定插槽/子内容边界时的兜底 `content` 值 |
| `includeDescription` | `boolean` | `true` | 是否把组件 JSDoc 摘要写入 `contract.description` |
| `warnPartial` | `boolean` | `true` | 是否针对跳过属性、具名插槽、未定插槽等输出警告 |
| `onDiagnostic` | `(d: ExtractDiagnostic) => void` | 无 | 接收分析过程中产生的每一条诊断信息 |
| `include` | `readonly (string \| RegExp)[]` | 无 | 仅检查路径匹配任一模式的源码文件 |
| `exclude` | `readonly (string \| RegExp)[]` | 无 | 跳过路径匹配任一模式的源码文件 |

---

## 2. 支持的提取规则

- **Vue 3 SFC（`.vue`）**：支持 `<script setup lang="ts">` 的 `defineProps<T>()`、`withDefaults(...)`、解构默认值、`defineSlots<T>()`、`defineEmits<T>()`、`defineModel<T>()`、`<template>` 内 `<slot>` 扫描，以及 `<script lang="ts">` 的 `defineComponent(...)`。
- **React TSX（`.tsx`）**：支持函数组件、`forwardRef`、`memo`、类组件；自动提取 `props`、受控回调（如 `onChange` / `onValueChange`）与 `children`（纯文本/数字推导为 `'inline'`，其余非空元素推导为 `'blocks'`，无 `children` 或 void 元素推导为 `'none'`），并过滤 `@types/react` / DOM 继承属性。
- **第三方 `.d.ts` 声明**：支持 Element Plus、Reka UI（含 Volar 泛型 `.d.ts`）与 React 声明文件，自动过滤 Vue 内部属性（`class` / `style` / `key` / `ref` / `onVnode*`）与 DOM 继承属性。
- **JSDoc `@imd-*` 注解**：
  - 组件级：`@imd-content none | inline | blocks` 显式覆盖内容边界；摘要文本自动填入 `contract.description`。
  - 属性级：`@imd-integer`、`@imd-min <n>`、`@imd-max <n>`、`@imd-min-length <n>`、`@imd-max-length <n>`、`@imd-ignore`（属性默认值从 `withDefaults(...)` / 解构默认值读取，双向绑定 `model` 从 `defineModel` 或受控属性+事件推导）。

---

## 3. 编程式 API

除 Vite 插件外，`@intelligent-md/compiler` 也导出独立工具函数与长生命周期提取器，适用于自定义构建脚手架、CLI 校验与测试：

```ts
import {
  createContractExtractor,
  transformSource,
  extractComponentContract,
  formatDiagnostic
} from '@intelligent-md/compiler'

// 1. 单次源码转换
const result = transformSource('src/runtime.ts', sourceCode, { onUnavailable: 'error' })

// 2. 单组件契约提取
const single = extractComponentContract('src/MetricCard.vue', 'default', { name: 'MetricCard' })

// 3. 复用 TypeScript Program（支持增量失效与批量文件）
const extractor = createContractExtractor({ root: process.cwd() })
const transformed = extractor.transform('src/runtime.ts')
for (const d of transformed.diagnostics) console.warn(formatDiagnostic(d))
extractor.invalidate('src/MetricCard.vue')
extractor.dispose()
```

---

## 4. 诊断与优雅降级

- **未启用编译插件直接运行**：运行时 `createIntelligentMD` 抛出 `ContractError`，提示补充显式 `contract` 或启用 `@intelligent-md/compiler/vite`。
- **无法静态分析时的控制**：可通过 `onUnavailable: 'warn' | 'error' | 'silent'` 切换告警、中断构建或静默放行；局部不可表达的字段/插槽不会阻断整个组件提取（可通过 `warnPartial: false` 关闭部分信息警告）。

| 诊断码 | 常见触发场景 |
| --- | --- |
| `CONTRACT_UNAVAILABLE` | `component: null`、原生 HTML 标签（如 `'div'`）、无类型 JS 组件或动态 `components` 引用 |
| `SPREAD_UNAVAILABLE` | 注册对象中包含无法静态展开验证的 `...spread` |
| `DYNAMIC_KEY_UNAVAILABLE` | 组件表使用了计算属性键（`[key]: Comp`） |
| `SFC_UNAVAILABLE` | 遇到不支持的 SFC 语法（如外部 `<script src="...">`） |
| `COMPILER_UNAVAILABLE` | TypeScript `Program` 无法加载目标文件 |
| `RESERVED_PROP_SKIPPED` | 跳过运行时保留字段（`id`、`bind`、`action`、`args`） |
| `UNSUPPORTED_PROP_TYPE` | 属性类型无法映射为纯 JSON `Shape`（如函数或复杂联合） |
| `DUPLICATE_PROP_ALIAS` | `props` 映射后出现冲突的别名 |
| `SLOTS_INDETERMINATE` / `NAMED_SLOTS_IGNORED` | 插槽边界无法静态判定（回退 `defaultContent`）或包含具名插槽 |
| `EVENT_NOT_SERIALIZABLE` / `CONVERTER_UNTYPED` | 事件载荷非纯 JSON 或 `encode`/`decode` 缺少参数/返回类型 |
| `INVALID_ANNOTATION` | `@imd-*` JSDoc 注解参数不合法（如 `@imd-min` 与非数值混用） |
