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
    components: {
      Slider: {
        component: MySlider,
        contract: { content: 'none', props: { track: { type: 'string', required: true } } }
      }
    },
    ui: { Text: 'span' },
    dialects: { githubAlerts: true }
  }, options)
)
```

---

## 2. Preset Contract（预设契约）

`presets/contract`（`@intelligent-md/preset-contract`）集中定义官方 UI 预设的组件契约。每个预设自行选择封装哪些组件、哪些默认注册、哪些需要通过 `optional` 开启。两个预设都提供某个组件时，共用它的名称、内容类型、属性、默认值、绑定、事件和流式预览规则。模型只收到当前已注册的契约。

**第三方预设可以独立定义契约。** 直接用 `definePreset` 注册组件即可。即便与官方预设的组件同名，运行时也只使用最终注册的契约。第三方无需依赖 `@intelligent-md/preset-contract`。

### 四套官方预设当前默认提供的组件

AstraFoundry、Ant Design、Element Plus 与 Nuxt UI 共有 **14 个组件**。Astra 还提供 `CodeBlock`，Element Plus 与 Ant Design 还提供 `Image`。跨库文档建议用 Markdown 代码围栏和 `![说明](/cover.png)`。库里缺少对应组件时，渲染器会使用原生 HTML。显式组件标签只在注册了该组件的预设中可用。

| 功能 | 组件 | 用法 |
| --- | --- | --- |
| 布局与容器 | `Card`、`Divider` | 卡片接受可选的 `title` 和块级内容，分割线也可写成 Markdown `---` |
| 代码展示 | `CodeBlock`（Astra） | 其他预设将代码围栏渲染为 `<pre><code>`。显式组件接受 `code` 和可选的 `lang`、`meta` |
| 图片 | `Image`（Element Plus、Ant Design） | Astra 与 Nuxt UI 将 Markdown 图片渲染为 `<img>`。显式组件接受 `src`、`alt`、`title`、`width`、`height` 和 `fit` |
| 提示与状态 | `Alert`、`Badge` | 行内正文，`tone` 可选 `neutral`、`info`、`success`、`danger`。提示可加 `title`，标签可用 `variant="soft"` 或 `"outline"` |
| 数值展示 | `ProgressBar`、`Meter` | `ProgressBar` 表示任务进度，`Meter` 表示区间用量。两者的 `value` 均为 0–100，支持 `label`，可与数值输入共享 `bind` |
| 数值输入 | `Slider`、`NumberField` | `value`、`label`、`min`、`max`、`step`。默认范围 0–100，步长默认 1，最小 0.001 |
| 文本输入 | `TextField` | 字符串 `value`，支持 `label`、`placeholder`、`multiline` |
| 下拉单选 | `Select` | 必填的 `options` 至少包含一个 `{ label, value, disabled? }` 选项。`label` 和 `value` 均为非空字符串。控件支持 `label`、`placeholder`、`disabled` 和字符串 `value` |
| 布尔选择 | `Checkbox`、`Switch` | 布尔值 `checked`，文字写在标签内，可用 `label` 设置无障碍名称 |
| 切换按钮 | `Toggle` | 布尔值 `pressed` 默认为 `false`，文字写在标签内，可与 `Switch` 或 `Checkbox` 共享 `bind` |
| 操作 | `Button` | 行内文字，`variant` 可选 `primary`、`secondary`、`ghost`，通过 `press` 触发 `action` |

Element Plus 使用 `ElTag` / `ElInputNumber` / `ElCheckboxButton`；Ant Design 使用 `Tag` / `InputNumber` / `Button`（`aria-pressed`）；Nuxt UI 直接接入 `UCard`、`USelect`、`UInputNumber` 与 `UToggle`。下例在四套默认预设中都能运行。调整滑块或数字输入，进度条会同步更新。

```mdx
<Card title="阅读计划">
<Badge tone="success" variant="outline">进行中</Badge>
<ProgressBar label="已读" bind="reading" value={65} />
<Slider label="调整进度" bind="reading" />
<NumberField label="微调" bind="reading" step={5} />
<Divider />
<Select label="阅读时段" placeholder="选择时段" bind="period" options={[{"label":"早上","value":"am"},{"label":"晚上","value":"pm"}]} />
<Switch bind="reminder">开启提醒</Switch>
<Checkbox bind="reminder">接收阅读提醒</Checkbox>
<Toggle bind="reminder">阅读提醒</Toggle>
<Meter label="书架空间占用" value={45} />
</Card>
```

`Select` 显示选项的 `label`，将选项的 `value` 写入 `bind`。例如，选择「晚上」会把 `period` 设为 `"pm"`。每个值应唯一，重复时只显示第一项。未选择时默认值为 `""`。绑定值与选项不匹配时显示占位文字，并保留原值。

### 代码块

`IntelligentMarkdown` 搭配 Astra 预设时默认把代码围栏交给库自带的 `CodeBlock`，支持 Shiki 语法高亮、行号和复制原文。使用 Astra 时需安装 `shiki` 和 `motion`。行内代码保持原样。高亮支持 TypeScript、TSX、Bash、JSON、Diff 及 `js`、`sh` 等别名，未知语言按纯文本展示。

```ts title="app.ts" {2} wrap
const count = 3
console.log(count)
```

在 Astra 中，这个围栏会显示文件名、高亮第 2 行并自动折行。加 `no-line-numbers` 可隐藏行号。Astra 可用 `codeBlock: { showLineNumbers: false, maxHeight: 320, copyable: true }` 配置默认展示。设置 `markdown: { code: false }` 可让围栏使用原生渲染，同时保留显式组件。

### 按需开启的功能

`optional` 默认为 `false`。传数组按功能开启，`true` 开启该 UI 预设提供的全部扩展。下表中的每个选项独立生效。

| 选项 | AstraFoundry | Element Plus | Ant Design | Nuxt UI |
| --- | --- | --- | --- | --- |
| `statistic` | — | `Statistic` 展示统计值、精度、前后缀 | `Statistic` 展示统计值、精度、前后缀与状态色 | — |
| `image` | — | 为 `Image` 开启图片查看器选项 `previewSrcList`、`initialIndex` 和 `previewTeleported` | 为 `Image` 开启图片预览与 `preview`、`previewSrcList`、`initialIndex` | — |
| `timeline` | — | `Timeline` 与 `TimelineItem` | `Timeline` 与 `TimelineItem` | `Timeline` 与 `TimelineItem` |
| `rate` | — | `Rate` 星级评分 | `Rate` 星级评分（`Rate`） | `Rate` 星级评分（`UInputRating`） |
| `nativeProps` | `Card.emphasis`、`ProgressBar.tone`、数字输入增减按钮文案 | 卡片阴影、提示图标和 `warning`、`Badge.round` 与额外色调、环形进度、`Slider.showInput`、开关文案、按钮颜色等 | 卡片变体/尺寸/悬浮、提示图标/可关闭/横幅、标签 `solid`/额外色调、环形进度、开关文案、按钮 `danger`/`shape`/`block`、分割线样式等 | 卡片变体/描述、提示变体/可关闭、标签尺寸/变体、进度条颜色/尺寸、滑块 `tooltip`/颜色、按钮 `block`/`color`/`size`、分割线样式等 |

```ts
presetElementPlus({ optional: ['statistic', 'image', 'timeline'] })
presetAntDesign({ optional: ['statistic', 'image', 'timeline', 'rate', 'nativeProps'] })
presetNuxtUI({ optional: ['timeline', 'rate', 'nativeProps'] })
presetAstra({ optional: ['nativeProps'] })
```

**迁移已有文档**时，将 Element Plus 的 `Tag` 改为 `Badge`（MDC 用 `::badge`），并从 `optional` 移除 `tag`。需要 `round` 或 `tone="primary"`、`tone="warning"` 时开启 `nativeProps`。`include`、`exclude`、`prefix` 在组装后生效，`include` 只筛选已开启的组件。博客端应开启文章所用的同一组扩展。`images` 可独立配置资源键映射。需要点击预览时，开启 `optional: ['image']` 并为 `Image` 传入 `previewSrcList`。

**独立套件**直接从套件包引入。需要交互式[函数图](function-plot.md)时，安装 `@intelligent-md/function-plot` 并叠加 `presetFunctionPlot()`（Vue 用根入口，React 用 `/react`），它会自动复用 UI 预设提供的私有控件。

### 布局、Markdown 与流式渲染

- 四套官方预设均默认关闭内置布局。使用 `layouts: true` 开启 `Stack`、`Row`、`Grid`、`Box` 和 `Spacer`。
- 四套预设都支持 Markdown 分割线、任务列表与 GFM 表格。Element Plus 与 Ant Design 默认将 Markdown 图片路由至 `Image`（设置 `markdown: { img: false }` 可改用原生 `<img>` 并保留显式 `Image` 组件）。
- `Card` 和 `Alert` 收到 `title` 后可提前预览。`Slider`、`NumberField`、`ProgressBar`、`Meter` 和 `TextField` 收到 `label` 后可提前预览。标签完整后这些属性均可省略。`Select` 和 `Checkbox` 等待闭合再挂载。详见[流式预览与骨架](streaming.md)。
- `skeletons` 控制各库的专用骨架，Element Plus 默认开启，其余预设默认关闭。Astra 的套件私有 `ui.Text` 为 `strong`，其余预设为 `span`；四套预设均提供完整的 `ui` 私有控件（`Text`、`Slider`、`NumberField`、`Button`），可直接配合 `@intelligent-md/function-plot` 使用。

### 预设通用选项

四套官方预设均支持以下选项。
- `prefix?: string`：为所有导出组件名加前缀（同时自动重写 `markdown` 中的组件名引用，不影响私有 `ui`）
- `include?: readonly Name[]` / `exclude?: readonly Name[]`：裁剪暴露给模型与运行时的组件集合
- `markdown?: boolean | MarkdownRoutes`：关闭或覆写原生 Markdown 路由（含 `table` / `thead` / `tbody` / `tr` / `th` / `td` / `hr` / `img` / `code` / `checkbox`）
- `layouts?: boolean`：开启或关闭运行时内置响应式布局
- `dialects?: DialectsConfig`：为预设启用或定制 Markdown 方言扩展
- `labels?: Partial<...>`：覆写默认文案（默认英文，可配置中文或其他语言）

> [!TIP] Astra 扩展示例
> 这里开启了内置布局，并用 Astra 的 `NumberField` 与 `Slider` 共享进度。点击**源码**可调整步长，观察两种输入如何同步。

```mdx live title="Astra：滑块与数字输入联动"
<Card title="AstraFoundry 预设实时体验">
<Alert title="开箱即用" tone="success">无需手写字段映射，一行 presets 即可接入全套基础控件与原装表格。</Alert>
<ProgressBar label="部署进度" bind="presetDemo" value={80} />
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
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra({ optional: ['nativeProps'], tableCard: true }),
    presetFunctionPlot()
  ]
})
```

- Astra 默认使用原生 `Table` 套件和 `CodeBlock`。已有项目仍可使用 `presetAstraCodeBlock()` 单独配置围栏路由。
- **独立样式**：`@intelligent-md/preset-astra/style.css` 不要求宿主配置 Tailwind `@source` 扫描 preset 目录。

### `@intelligent-md/preset-element-plus`（Vue 3 + `element-plus`）

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetElementPlus({
      skeletons: true,
      optional: ['statistic', 'image', 'timeline'],
      table: 'el-table' // 'el-table' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **真实 `ElTable` 富文本路由**：默认通过 `ElTable` + `ElTableColumn` 渲染原生 GFM 表格，并保留表头与单元格内的加粗、代码、公式与列对齐，在 `<IntelligentMarkdown>` 与 `createMDCBlog` 的 `ProseTable` 中同样生效；也可切到 `table: 'styled'` 避免引入 `ElTable`。
- **自定义图片白名单**：可通过 `images: { keys, resolve }` 将 `Image` 的 `src` 限制为受控本地资源键。

### `@intelligent-md/preset-ant-design`（React 18 / 19 + `antd` 6）

```tsx
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-ant-design/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAntDesign({
      skeletons: true,
      optional: ['statistic', 'image', 'timeline', 'rate', 'nativeProps'],
      table: 'antd-table' // 'antd-table' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **原生主题集成**：自动沿用宿主 `<ConfigProvider>` 主题（含暗色算法与自定义 Design Token），无 Ant Design v6 废弃属性警告。
- **富文本 `Table` 与图片白名单**：默认通过 Ant Design `Table` 渲染原生 GFM 表格并保留单元格富文本与列对齐（兼容 `<IntelligentMarkdown>` 与 `createMDXBlog`），也可切到 `table: 'styled'`；`images: { keys, resolve }` 与 `optional: ['image']` 支持受控本地资源键与 `Image.PreviewGroup` 灯箱预览。
- **专用骨架与套件 `ui`**：支持 `skeletons: true`（基于 `Skeleton` 子组件）与完整 `ui` 私有控件，可直接驱动 `@intelligent-md/function-plot/react`。

### `@intelligent-md/preset-nuxt-ui`（Vue 3 + `@nuxt/ui` 4）

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-nuxt-ui/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetNuxtUI({
      skeletons: true,
      optional: ['timeline', 'rate', 'nativeProps'],
      table: 'card' // 'card' | 'styled' | false
    }),
    presetFunctionPlot()
  ]
})
```

- **宿主环境配置**：在 Nuxt 应用中启用 `@nuxt/ui` 模块即可；在纯 Vue + Vite 应用中将 `@vitejs/plugin-vue` 与 `@nuxt/ui/vite` 加入插件列表，使用 `app.use(ui)` 安装 `@nuxt/ui/vue-plugin` 默认导出，并在全局样式中依次引入 `@import "tailwindcss";` 与 `@import "@nuxt/ui";`（未使用 Vue Router 时可向 Vite 插件传入 `{ router: false }`；若 TypeScript 直接校验 `.vue.d.ts`，需开启 `allowArbitraryExtensions: true`）。
- **纯 Node 契约可用**：内部通过 `defineAsyncComponent` 延迟加载 `@nuxt/ui/components/*.vue`，在无 Vite / Nuxt 环境的纯 Node 服务端依然可以直接执行契约注册、`generatePrompt()` 与会话校验。
- **语义 Token 与 `UToggle` / `UInputRating`**：内置原生 `UToggle`、`UInputRating`、基于 `--ui-*` 变量的时间线/表格/骨架与 `.imd-function` 主题映射，自动跟随 Nuxt UI 明暗主题。

---

## 4. 图表扩展预设（Charts）

`@intelligent-md/preset-contract/charts` 定义了跨库统一的 4 个有界图表契约；各 UI 预设通过独立的 `/charts` 子入口提供按需图表扩展（底层图表库均为可选 `peerDependencies`，不使用时不引入任何额外依赖）。

### 共享图表契约

| 组件 | 适用场景 | 属性 | 流式预览 |
| --- | --- | --- | --- |
| `BarChart` | 分组 / 堆叠柱状图 | `title?`、`unit?`、`labels`（1–48 项）、`series`（1–8 组 `{ name, values }`）、`stacked?`、`legend?`、`height?`（160–640，默认 300） | `labels` 与 `series.values` 就绪后流式渐进预览 |
| `LineChart` | 单/多序列折线图 | 同上，支持 `smooth?`、`points?` | 同上 |
| `AreaChart` | 平滑/堆叠面积图 | 同上，支持 `stacked?`、`smooth?` | 同上 |
| `PieChart` | 饼图 / 环形图 | `title?`、`unit?`、`items`（1–16 项 `{ label, value >= 0 }`）、`donut?`、`legend?`、`height?` | `items` 就绪后流式渐进预览 |

同一份 MDX / MDC 文档可在三套图表后端间零改写运行：

```mdx
<BarChart title="季度流量" unit="k" labels={["Q1","Q2","Q3","Q4"]} series={[{"name":"桌面端","values":[120,150,180,210]},{"name":"移动端","values":[80,110,145,190]}]} stacked={true} />
<LineChart title="增长趋势" unit="k" labels={["Q1","Q2","Q3","Q4"]} series={[{"name":"桌面端","values":[120,150,180,210]}]} smooth={true} points={true} />
<PieChart title="渠道占比" unit="%" items={[{"label":"自然搜索","value":52},{"label":"社区推荐","value":31},{"label":"直接访问","value":17}]} donut={true} />
```

### 三套图表扩展接入方式

| 预设子入口 | 工厂函数 | 底层引擎 | 可选宿主依赖 |
| --- | --- | --- | --- |
| `@intelligent-md/preset-element-plus/charts` | `presetElementPlusCharts()` | ECharts（SVG 渲染） | `echarts`、`vue-echarts` |
| `@intelligent-md/preset-ant-design/charts` | `presetAntDesignCharts()` | Ant Design Charts（G2） | `@ant-design/charts` |
| `@intelligent-md/preset-nuxt-ui/charts` | `presetNuxtUICharts()` | Nuxt UI `UChart`（TanStack Charts） | `@tanstack/charts` |

```ts
// Element Plus + ECharts (Vue 3)
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
const elRuntime = createIntelligentMD({
  presets: [presetElementPlus(), presetElementPlusCharts()]
})

// Ant Design + Ant Design Charts (React 18 / 19)
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetAntDesignCharts } from '@intelligent-md/preset-ant-design/charts'
const antRuntime = createIntelligentMD({
  presets: [presetAntDesign(), presetAntDesignCharts({ skeletons: true })]
})

// Nuxt UI + TanStack Charts (Vue 3)
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetNuxtUICharts } from '@intelligent-md/preset-nuxt-ui/charts'
const nuxtRuntime = createIntelligentMD({
  presets: [presetNuxtUI(), presetNuxtUICharts({ skeletons: true })]
})
```

- **通用选项**：三套图表扩展均支持 `prefix`、`include`、`exclude`、`skeletons`、`animate`（默认 `false` 避免流式更新反复重播动画）与 `labels: { loading }`。
- **Element Plus（ECharts）**：额外支持 `autoresize`（默认 `true`）与 `colors`，并通过 `defineAsyncComponent` 懒加载 ECharts 渲染器。
- **Ant Design Charts**：通过 `React.lazy` 按需懒加载 `@ant-design/charts`，并支持 `theme: 'auto' | 'classic' | 'classicDark'`（默认 `'auto'`，自动识别宿主 `<ConfigProvider>` 明暗主题）。
- **Nuxt UI（TanStack Charts）**：复用 `<UChart>` 与 `--ui-chart-*` 明暗主题变量，支持 `colors` 与 `tooltip`（默认 `true`；开启悬浮提示时需在应用根节点包裹 `<UApp>`，若独立挂载未包 `<UApp>` 可传 `tooltip: false`）。
