# 快速上手

[项目主页](../README.zh-CN.md) · [组件与 UI 库](components.md) · [流式与容错](streaming.md) · [动作、服务与模型接入](actions-services.md) · [官方套件](kits.md) · [API 参考](api.md)

`intelligent-md` 将流式生成的 Markdown 与声明式组件（MDX / MDC 子集）安全地解析、校验并渲染为可交互的 **Vue 3** 或 **React 18 / 19** 页面。

解析器不编译文档、不执行任意 JavaScript、不注入原始 HTML。模型只需要按照运行时导出的组件契约 JSON 输出标签和字面量属性，宿主完全掌控 UI 库实现、状态绑定与外部服务权限。

---

## 1. 包架构与选择

| 包名 | 路径 | 职责 | 依赖 |
| --- | --- | --- | --- |
| `@intelligent-md/core` | `packages/core` | 契约类型、语义树、诊断类型与 JSON Schema 校验 | 无框架、无 DOM 依赖 |
| `@intelligent-md/parser` | `packages/parser` | Markdown / MDX / MDC 增量解析器、流式预览与容错恢复 | `core`、`mdast-util-from-markdown` |
| `@intelligent-md/runtime` | `packages/runtime` | 组件注册、会话管理、共享状态、动作路由、服务调度与 Prompt 导出 | `core`、`parser` |
| `@intelligent-md/vue` | `packages/vue` | Vue 3 渲染器、内置布局、KaTeX 公式、错误隔离与 Hooks | `core`、`runtime`、`vue >= 3.5` |
| `@intelligent-md/react` | `packages/react` | React 18/19 渲染器、内置布局、KaTeX 公式、错误隔离与 Hooks | `core`、`runtime`、`react >= 18.3` |
| `@intelligent-md/map` | `kits/map` | 可选地图套件（契约、Vue / React 视图、[Google、Mapbox、OSM、高德与 Apple 地图适配](kits.md#接入第三方地图)） | `core`（peer 可选 `vue` / `react` / `leaflet`） |
| `@intelligent-md/function-plot` | `kits/function-plot` | 可选通用函数图套件（安全表达式引擎、采样与纯 SVG 交互画布） | `core`（peer 可选 `vue` / `react`） |

> [!NOTE]
> 当前仓库为私有 pnpm 工作区，各包入口直接指向 TypeScript 源文件（`packages/react` 与 `packages/vue` 均不依赖 JSX 预编译即可在 Node 22+ 与 Vite 中直接加载）。

最小依赖组合：
- **Vue 3 应用**：`@intelligent-md/runtime` + `@intelligent-md/vue`
- **React 18 / 19 应用**：`@intelligent-md/runtime` + `@intelligent-md/react`
- **服务端 / 无界面校验与 Prompt 导出**：`@intelligent-md/runtime`（或仅 `@intelligent-md/core` + `@intelligent-md/parser`）

---

## 2. Vue 3 快速接入

```ts
import { createApp, defineComponent, h, onBeforeUnmount } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'

// 1. 准备任意 Vue 组件（也可直接映射 Element Plus / Reka UI 等第三方组件）
const AppSlider = defineComponent({
  props: { value: Number, label: String, min: Number, max: Number, step: Number },
  emits: ['change'],
  setup(props, { emit }) {
    return () => h('label', [
      props.label,
      h('input', {
        type: 'range',
        value: props.value,
        min: props.min,
        max: props.max,
        step: props.step,
        onInput: (e: Event) => emit('change', (e.target as HTMLInputElement).valueAsNumber)
      })
    ])
  }
})

// 2. 创建运行时（应用级单例或按页面配置）
const runtime = createIntelligentMD({
  components: {
    Card: 'section',
    Button: { component: 'button', events: { press: 'click' } },
    Slider: AppSlider
  },
  onDiagnostic: ({ kind, diagnostic }) => {
    console.debug('[imd]', kind, diagnostic.code, diagnostic.message)
  }
})

// 3. 在组件内打开会话并交给 <IntelligentMarkdown>
const App = defineComponent({
  setup() {
    const session = runtime.open({
      documentId: 'demo',
      format: 'mdx',
      initialState: { zoom: 8 }
    })

    session.append('## 杭州一日游\n\n')
    session.append('<Slider label="缩放" bind="zoom" max={18} />')
    session.finish()

    onBeforeUnmount(() => session.dispose())
    return () => h(IntelligentMarkdown, { session })
  }
})

createApp(App).mount('#app')
```

---

## 3. React 18 / 19 快速接入

```tsx
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createIntelligentMD, type Session } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import '@intelligent-md/react/math.css'

function AppSlider({
  value = 0,
  label,
  min = 0,
  max = 100,
  step = 1,
  onChange
}: {
  value?: number
  label?: string
  min?: number
  max?: number
  step?: number
  onChange?: (next: number) => void
}) {
  return (
    <label>
      <span>{label}</span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={e => onChange?.(e.currentTarget.valueAsNumber)}
      />
    </label>
  )
}

const runtime = createIntelligentMD({
  components: {
    Card: 'section',
    Button: { component: 'button', events: { press: 'onClick' } },
    Slider: AppSlider
  }
})

function Reader({ source }: { source: string }) {
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const next = runtime.open({
      documentId: 'demo',
      format: 'mdx',
      initialState: { zoom: 8 }
    })
    next.append(source)
    next.finish()
    setSession(next)
    return () => next.dispose()
  }, [source])

  return session ? <IntelligentMarkdown session={session} /> : null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Reader source={'## 杭州一日游\n\n<Slider label="缩放" bind="zoom" max={18} />'} />
  </StrictMode>
)
```

> [!TIP] React `<StrictMode>` 与 Vite 提示
> - `@intelligent-md/react` 完整兼容 React 19 `<StrictMode>`。建议在 `useEffect` 内创建并在 cleanup 中 `dispose()` 会话，不要在清理后继续复用已被销毁的 `Session`。
> - 若项目在 Vite 中使用自动 JSX 运行时（无需手动 `import React`），请确保 `tsconfig.json` 配置了 `"jsx": "react-jsx"`，或在 `vite.config.ts` 中启用 `esbuild: { jsx: 'automatic' }` / `@vitejs/plugin-react`。

---

## 4. MDX 与 MDC 双格式切换

宿主在 `runtime.open({ format })` 与 `runtime.generatePrompt({ format })` 中显式指定 `'mdx'` 或 `'mdc'`。两种格式共享同一套组件注册表、校验规则和语义树：

```mdx live title="MDX 实时演示"
<Card title="行程缩放（MDX）">
<ProgressBar label="缩放比例" bind="zoom" value={45} tone="result" />
<Slider label="缩放" bind="zoom" min={0} max={100} />
<Button bind="zoom" target={100} variant="primary">设为最大</Button>
</Card>
```

等价 MDC（同样可实时交互与流式回放）：

```mdc live title="MDC 实时演示"
::card{title="行程缩放（MDC）"}
:::progress-bar{label="缩放比例" bind="zoom" :value="45" tone="result"}
:::
:::slider{label="缩放" bind="zoom" :min="0" :max="100"}
:::
:::button{bind="zoom" :target="100" variant="primary"}
设为最大
:::
::
```

关键差异速查：
- **标签名**：MDX 使用大写驼峰（如 `<Card>`，内置布局也接受 `<stack>` 等小写别名）；MDC 使用短横线（如 `::card`），每深入一层嵌套增加一个冒号（`::` → `:::` → `::::`）。
- **类型属性**：字符串两端均可写 `label="缩放"`；数字、布尔、数组和对象在 MDX 中使用花括号（`max={18}`、`items={[{"a":1}]}`），在 MDC 中使用冒号前缀（`:max="18"`、`:items='[{"a":1}]'`）。

完整的语法边界与支持清单见 [COMPATIBILITY.md](../COMPATIBILITY.md)。

---

## 5. 流式输入与会话生命周期

每份正在生成的文档（例如对话中的每一轮回复）都应拥有独立的 `Session`：

```ts
const session = runtime.open({
  documentId: 'turn-1',
  format: 'mdx',
  initialState: { zoom: 8 },
  recoverDisplayProps: true // 连接大模型实时输出时建议开启
})

const decoder = new TextDecoder()
for await (const bytes of byteStream) {
  // 只传入本次新增的增量片段，不要重复传入累计全文
  session.append(decoder.decode(bytes, { stream: true }))
}
const tail = decoder.decode()
if (tail) session.append(tail)

// 结束输入：已挂载的组件继续保持可交互状态
session.finish()
```

生命周期要点：
1. **微任务合批**：连续的 `session.append(chunk)` 会在微任务中自动合并解析与提交；单步调试或测试时可调用 `session.flush()` 立即同步提交。
2. **输入结束不等于销毁**：`session.finish()` 只是宣告文档流结束并执行未闭合节点的终态恢复，页面上的滑块、表单、图表和地图仍可继续交互。
3. **宿主负责释放**：渲染器不会擅自销毁外部传入的 `session`。组件卸载、切换文档或清空对话时，由创建者调用 `session.dispose()`，取消在途服务请求并释放实例上下文。
4. **编辑已有文档**：流式会话面向尾部追加。如果用户在编辑器中修改中间源码，应关闭旧会话并 `runtime.open(...)` 新会话（可把旧快照中已验证的 `state` 作为 `initialState` 传入）。

---

## 6. 数学公式样式

行内公式使用 `$...$`（定界符内侧不留空格、不跨行），独立公式使用独占一行的 `$$...$$` 或前后两行 `$$` 包围的多行块。

只需在应用入口引入对应渲染器的本地 KaTeX 样式即可（无需外链 CDN）：

```ts
// Vue 3
import '@intelligent-md/vue/math.css'

// React
import '@intelligent-md/react/math.css'
```

KaTeX 采用按需动态导入；公式语法错误、超长（> 8192 字符）或加载失败时仅该公式回退为原始纯文本，不影响周围正文和组件。如果自定义组件的字符串属性里包含行内公式，可使用渲染器导出的 `mathText(text)` 或 `MathFormula` 渲染。
