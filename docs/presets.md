# UI 预设指南（Presets）

[快速上手](getting-started.md) · [组件与 UI 库](components.md) · [内置布局与 Markdown](markdown.md) · [博客站无缝移植](blog-portability.md) · [函数图像套件](function-plot.md) · [地图套件](map.md) · [API 参考](api.md)

`intelligent-md` 提供类似 UnoCSS `presets: [presetWind4()]` 的组合式预设系统。你可以用一行配置接入一整套 UI 组件库（含契约、事件映射、流式骨架、原生 Markdown 路由与套件私有 `ui` 控件），并随时用后续预设或顶层配置按需覆写。

---

## 1. 工作机制（`definePreset` 与 `presets`）

`createIntelligentMD`、`createMDXBlog`、`createMDCBlog` 与 `createBlogStore` 均原生接受 `presets` 数组：

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      table: 'el-table'
    })
  ],
  // 顶层配置永远优先，可叠加业务组件或覆写任意内置组件
  components: {
    OrderCard: MyOrderCard
  }
})
```

### 合并规则
- `presets` 数组支持条件值（自动忽略 `false` / `null` / `undefined`）与嵌套子预设（`preset.presets`）。
- 数组从左到右覆盖，顶层传入的 `components`、`markdown`、`ui`、`services`、`layouts`、`dialects` 始终优先。
- 预设支持通过 `dialects?: DialectsConfig` 声明默认 Markdown 方言扩展，与顶层及会话级 `dialects` 按层合并（详见[内置布局与 Markdown](markdown.md#2-markdown-方言开关dialects)）。
- 预设提供的私有 `ui`（供 `@intelligent-md/function-plot` / `@intelligent-md/map` 通过 `useComponents()` 消费，不进入模型契约）会自动透传到 `session.ui` 与博客 `store.ui`，渲染器 `<IntelligentMarkdown ui={...} />` 仍可局部覆写。

### `Preset` 结构与自定义预设

```ts
import { definePreset, scopePreset, type Preset } from '@intelligent-md/runtime'

// Preset 完整字段：name, presets?, components?, markdown?, ui?, services?, layouts?, dialects?
export const presetMyCompany = definePreset<{ prefix?: string }>((options = {}): Preset =>
  scopePreset({
    name: 'my-company',
    components: { /* ... */ },
    markdown: { hr: 'Divider' },
    ui: { Text: 'span' },
    dialects: { githubAlerts: true }
  }, options)
)
```

---

## 2. 跨库统一基础语义组件

三套官方预设对常见基础组件对齐了统一语义名与逻辑契约，使同一份 MDX / MDC 文档与博客文章可直接在不同 UI 库之间切换：

| 组件名 | `content` | 核心属性与模型 | 说明 |
| --- | --- | --- | --- |
| `Card` | `'blocks'` | `title?` | 卡片容器（各库附加 `emphasis` / `footer` / `shadow` 等扩展） |
| `Alert` | `'inline'` | `title?`, `tone?` | 提示横幅（Astra / Element Plus） |
| `Divider` | `'none'` | 无 | 分割线，自动路由原生 Markdown `---` |
| `Button` | `'inline'` | `press` 事件 | 标准动作按钮，兼容 `action="<id>.<method>"` 与套件 |
| `Slider` | `'none'` | `value`, `label?`, `min`, `max`, `step` | 数值滑块，可双向 `bind` 与热换库 |
| `ProgressBar` | `'none'` | `value` (`0..100`), `label?` | 进度条（避开原生 `<progress>` 冲突） |
| `Checkbox` | `'inline'` | `checked` | 复选框 |
| `Switch` | `'inline'` | `checked` | 开关 |
| `TextField` | `'none'` | `value`, `label?`, `placeholder?`, `multiline?` | 单行/多行文本输入（避开 `<input>` / `<textarea>` 冲突） |

所有官方预设共享以下通用选项：
- `prefix?: string`：为所有导出组件名加前缀（同时自动重写 `markdown` 中的组件名引用，不影响私有 `ui`）
- `include?: readonly Name[]` / `exclude?: readonly Name[]`：裁剪暴露给模型与运行时的组件集合
- `markdown?: boolean | MarkdownRoutes`：关闭或覆写原生 Markdown 路由（含 `table` / `thead` / `tbody` / `tr` / `th` / `td` / `hr` / `img`）
- `layouts?: boolean`：开启或关闭运行时内置响应式布局
- `dialects?: DialectsConfig`：为预设启用或定制 Markdown 方言扩展（三套官方预设均支持透传该选项）
- `labels?: Partial<...>`：覆写默认文案（默认英文，可配置中文或其他语言）

> [!TIP] 一套文档语法，三套官方预设通用
> 下方示例完全由统一语义基础组件构成，点击右上角**源码**即可实时修改属性并观察 `@intelligent-md/preset-astra` 渲染效果：

```mdx live title="官方预设基础语义组件总览"
<Card title="AstraFoundry 预设实时体验">
<Alert title="开箱即用" tone="success">无需手写字段映射，一行 presets 即可接入全套基础控件与原装表格。</Alert>
<ProgressBar label="部署进度" bind="presetDemo" value={80} tone="result" />
<Slider label="调整进度" bind="presetDemo" />
<Row gap="md">
<NumberField label="数值微调" bind="presetDemo" min={0} max={100} step={5} />
<Switch checked={true}>自动路由原生 Markdown</Switch>
</Row>
<TextField label="自定义备注" placeholder="支持受控双向绑定…" />
</Card>
```

---

## 3. 官方预设一览

### `@intelligent-md/preset-astra`（React 19 + `@astrafoundry/design`）

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra({ tableCard: true }),
    presetAstraCodeBlock(),
    presetAstraFunctionPlot()
  ]
})
```

- **包含组件**：`Card`、`Alert`、`Badge`、`Divider`、`ProgressBar`、`Meter`、`Slider`、`NumberField`、`Checkbox`、`Switch`、`Toggle`、`TextField`、`Button`。
- **原装复合表格与代码块路由**：通过 `markdown` 的 `table` / `thead` / `tbody` / `tr` / `th` / `td` 直连 `@astrafoundry/design/ui` 原装 `Table` 套件；叠加 `presetAstraCodeBlock()` 可将围栏代码块路由到 `@astrafoundry/design/beui/agents/code-block` 原装 `CodeBlock`（自带 Shiki 亮暗双主题高亮、行号与复制动效）。
- **独立样式**：`@intelligent-md/preset-astra/style.css` 不要求宿主配置 Tailwind `@source` 扫描 preset 目录。

### `@intelligent-md/preset-element-plus`（Vue 3 + `element-plus`）

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      table: 'el-table' // 'el-table' | 'styled' | false
    })
  ]
})
```

- **包含组件**：`Row`、`Col`、`Divider`、`Image`、`Card`、`Alert`、`Tag`、`Statistic`、`Timeline`、`TimelineItem`、`ProgressBar`、`Slider`、`Checkbox`、`Switch`、`Rate`、`TextField`、`Button`。
- **真实 `ElTable` 富文本路由**：默认通过 `ElTable` + `ElTableColumn` 渲染原生 GFM 表格，并保留表头与单元格内的加粗、代码、公式与列对齐，在 `<IntelligentMarkdown>` 与 `createMDCBlog` 的 `ProseTable` 中同样生效；也可切到 `table: 'styled'` 避免引入 `ElTable`。
- **自定义图片白名单**：可通过 `images: { keys, resolve }` 将 `Image` 的 `src` 限制为受控本地资源键。

### `@intelligent-md/preset-reka`（Vue 3 + `reka-ui`）

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetReka } from '@intelligent-md/preset-reka'
import '@intelligent-md/preset-reka/style.css' // 省略即可保持完全 headless

const runtime = createIntelligentMD({
  presets: [presetReka()]
})
```

- **包含组件**：`Card`、`Button`、`Slider`、`ProgressBar`、`Checkbox`、`Switch`、`Toggle`、`Divider`、`Accordion`、`AccordionItem`。
- **默认开启内置布局**：`layouts: true`，直接搭配 `Stack` / `Row` / `Grid` / `Box` / `Spacer` 使用；`Divider` 覆写内置分割线并接管原生 `---`。
- **可选主题样式**：引入 `@intelligent-md/preset-reka/style.css` 获得基于 `--imd-rk-*` CSS 变量的默认外观，省略即纯无头原语。
