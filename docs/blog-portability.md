# 博客站无缝移植指南（MDX / MDC）

[项目主页](../README.zh-CN.md) · [快速上手](getting-started.md) · [动作、服务与模型接入](actions-services.md) · [API 参考](api.md) · [语法兼容表](../COMPATIBILITY.md)

`intelligent-md` 支持把大模型生成的交互式文档无缝移植到标准 **MDX（`@mdx-js/mdx` v2/v3：Next.js、Astro、Docusaurus、Fumadocs 等）** 与 **MDC（`@nuxtjs/mdc` / Nuxt Content）** 博客站。根据博客站是否需要保留 `bind` / `action` 交互，提供两条开箱即用的路径：

1. **零依赖静态移植（`mode: 'static'`）**：将输出规范化为纯标准 `.mdx` / `.mdc` 文件，自动固化当前共享状态、剥离运行时属性、补齐块级空行与正文转义，直接放入博客文章目录即可由博客自带编译器渲染。
2. **保留交互移植（`@intelligent-md/react/blog` / `@intelligent-md/vue/blog`）**：继续使用博客站原生的 MDX / MDC 编译器，通过一层轻量 Provider 与组件包装器在博客文章内保留 `bind` 共享状态、`id` / `action` 路由、外部服务调度、内置布局与 `FunctionPlot` / `Map` 套件。

---

## 1. 标准规范对齐说明

- **YAML Frontmatter**：解析器原生支持文档顶部的 `---\n...\n---` Frontmatter（流式期间静默暂存，不闪现原文），结果挂在 `tree.frontmatter`，导出时可保留、合并或覆写。
- **博客常见 Markdown**：支持图片（带安全协议校验）、GFM 表格（含列对齐）、删除线（`~~text~~`）与任务列表（`- [x]` / `- [ ]`）。
- **MDX v2/v3 严格兼容**：
  - 导出时自动在块级 JSX 标签与内部 Markdown（标题、列表、表格、公式）之间补齐空行；行内组件（如 `Button`）保持单行文本，避免生成非法的 `<button><p>...</p></button>`。
  - 统一输出标准 PascalCase 组件名（如 `<Stack>` 而非小写别名 `<stack>`）。
  - 自动转义正文中的 `{`、`}`、`<` 与字面量 `$`（如价格 `$100`），同时保持行内公式、块公式和代码块原样不变。
  - 含引号或换行的字符串属性自动序列化为标准 JSX 表达式 `prop={"..."}`。
- **标准 `@nuxtjs/mdc` 兼容**：
  - 解析器同时兼容标准 `@nuxtjs/mdc` 的**外层冒号多、内层冒号少**（`::::stack` → `:::row` → `::spacer`）以及流式内层递增写法。
  - 导出器按子树深度自底向上计算冒号层数，始终输出标准 `@nuxtjs/mdc` 外层冒号更多的嵌套格式。
  - `mdcProps: 'auto'`（默认）对简单属性输出紧凑内联 `{key="val" :min="0"}`；当属性包含反斜杠（如 LaTeX `$\\sin x$`）、单引号（如 `f'(x)`）或换行时，自动升级为标准 MDC YAML 属性块（`--- ... ---`），避免 `remark-mdc` 内联转义破坏 JSON。也可显式指定 `'inline'` 或 `'yaml'`。

---

## 2. 从会话或原文导出标准 `.mdx` / `.mdc`

### 从实时会话导出（固化读者已调节的状态）

```ts
// 静态零依赖版：固化当前 state（如滑块拖到 zoom=15），剥离 bind/action/args/id
const staticMdx = session.export({
  format: 'mdx',
  mode: 'static',
  frontmatter: { title: '杭州一日游', date: '2026-12-29', tags: ['travel'] },
  actionFallback: 'strip-attrs', // 'strip-attrs' | 'text' | 'drop'
  imports: {
    Stack: { from: '@intelligent-md/react/blog', imported: 'Stack' },
    Card: '@/components/Card'
  }
})

// 跨格式导出为 Nuxt Content 标准 MDC（即使会话原本是 MDX）
const nuxtMdc = session.export({
  format: 'mdc',
  mode: 'static',
  frontmatter: { title: '杭州一日游' },
  mdcProps: 'auto' // 'auto' | 'inline' | 'yaml'
})
```

### 清洗大模型原始输出并跨格式转换

即使流式渲染时开启了 `recoverDisplayProps: true` 修复模型笔误，也可以用 `runtime.exportDocument` 产出干净、能直接通过 `@mdx-js/mdx` 与 `remark-mdc` 编译的文件：

```ts
const { content, diagnostics } = runtime.exportDocument({
  source: rawModelOutput,
  from: 'mdx',
  to: 'mdc',
  mode: 'static',
  recoverDisplayProps: true,
  componentMap: { Card: 'Callout' } // 按目标博客已有组件名重映射
})
```

---

## 3. 让大模型直接输出静态可移植文章

如果目标是生成纯静态博客文章，不需要 `bind` / `action` 交互，调用 `generatePrompt` 时传入 `mode: 'static'` 与 `frontmatter` 即可：

```ts
const contractJson = runtime.generatePrompt({
  format: 'mdx',
  mode: 'static',
  frontmatter: ['title', 'description', 'date', 'tags']
})
```

静态模式下导出契约会自动隐藏 `id`、`bind`、`action`、`args` 与 `model`/`events`/`actions`，模型只会输出标准 Markdown、数学公式与纯声明式组件。

---

## 4. 在 React MDX 博客中保留交互（Next.js / Astro / Docusaurus / Fumadocs）

博客站继续使用自身原有的 MDX 编译器（`@next/mdx`、`@astrojs/mdx`、Fumadocs、Docusaurus 等），无需引入 `<IntelligentMarkdown>`：

### 仅需内置布局（零 Provider）

```tsx
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/react/blog'
import Post from './posts/hangzhou.mdx'

export default function Page() {
  return <Post components={{ Stack, Row, Grid, Box, Spacer, Divider }} />
}
```

### 完整保留 `bind`、`action`、服务与套件

```tsx
// mdx-blog.tsx
import { createMDXBlog } from '@intelligent-md/react/blog'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'
import { Card, Slider, Button } from './components/ui'

export const mdxBlog = createMDXBlog({
  components: {
    Card,
    Slider,
    Button: { component: Button, events: { press: 'onClick' } },
    FunctionPlot: functionPlotView({ Plot, Slider, Button: { component: Button, events: { press: 'onClick' } }, Text: 'span' })
  },
  services: { geocode },
  layouts: true
})

// pages/blog/[slug].tsx
import Post from './posts/hangzhou.mdx'
import { mdxBlog } from './mdx-blog'

export default function BlogPost() {
  return (
    <mdxBlog.Provider initialState={{ zoom: 12 }}>
      <Post components={mdxBlog.components} />
    </mdxBlog.Provider>
  )
}
```

> [!TIP]
> 即使某篇文章忘记包一层 `<mdxBlog.Provider>`，通过 `mdxBlog.components` 渲染的组件依然会以独立局部状态正常挂载，不会抛错。

---

## 5. 在 Vue / Nuxt Content 博客中保留交互（`@nuxtjs/mdc`）

```ts
// plugins/intelligent-md-blog.ts
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'
import Card from '~/components/Card.vue'
import Slider from '~/components/Slider.vue'
import Button from '~/components/Button.vue'

export const mdcBlog = createMDCBlog({
  components: {
    Card,
    Slider,
    Button,
    FunctionPlot: functionPlotView({ Plot, Slider, Button, Text: 'span' })
  },
  services: { geocode },
  layouts: true
})
```

注册与使用：
- **Vue 插件一键注册**：`app.use(mdcBlog.plugin)`（自动注册 `IntelligentMDBlogProvider`、PascalCase 组件以及带连字符的 kebab-case 组件，自动避开 `button`/`map` 等原生 HTML 标签名冲突）。
- **直接传给 MDC 渲染器**：`mdcBlog.components` 同时包含 PascalCase（`FunctionPlot`、`Stack`）与 kebab-case（`function-plot`、`stack`）键，可直接交给 `<MDCRenderer>` 或自定义 AST 渲染器。
- **文章级交互状态**：用 `<IntelligentMDBlogProvider :initial-state="{ zoom: 12 }">` 包裹文章正文即可开启跨组件 `bind` 同步与 `action` 路由；不包裹时仍可独立运行。

---

## 6. 原生 Markdown 写法直通已绑定组件（表格 / 图片 / 分割线）

为了让大模型直接输出 100% 可移植的原生 Markdown（`---`、`![alt](url)`、`<img src="..." width="480" />`、GFM 表格、`[link](url)`、`> quote`、代码块），而渲染端仍使用宿主自己的 UI 组件库（如 `ElDivider`、`ElImage`、`ElTable`、`RekaSeparator`、`Separator` 等），可以通过 `markdown` 路由表将原生 Markdown 元素绑定到已注册组件或直接组件：

```ts
const runtime = createIntelligentMD({
  components: { ElDivider, ElImage },
  markdown: {
    hr: 'ElDivider',                         // `---` 复用已注册 ElDivider（支持 replaceComponents 热换库）
    img: 'ElImage',                          // `![alt](url)` 与安全 `<img ... />` 复用 ElImage 的 props/encode
    table: {
      component: MyDataTable,                // 支持直接接数据驱动表格组件
      mapProps: ({ headers, rows, records, align }) => ({ columns: headers, data: records, align })
    },
    blockquote: MyCallout,
    a: MyLink,
    code: MyCodeBlock
  }
})
```

- **安全自动路由**：未传 `markdown` 时，如果宿主在 `components` 中显式覆写了 `Divider`、或注册了带 `src` 的 `Image`、或注册了块级 `Table`（`content: 'blocks'`），对应原生 Markdown 会自动路由到这些组件；可传 `markdown: { hr: false }` 单独关闭。
- **自动回退**：若 `img` 路由到的已注册组件通过 Schema 限制了白名单（例如 `ElImage` 仅接受本地素材键）或 `encode` 抛错，未命中的普通外链图片会自动平滑回退为原生 `<img>`，不会报错中断正文。
- **博客端同步生效**：在 `createMDXBlog({ presets, components, markdown })` 中会自动导出 `hr`/`img`/`table`/`thead`/`tbody`/`tr`/`th`/`td`/`a`/`blockquote`，在 `createMDCBlog({ presets, components, markdown })` 中会自动导出 `ProseHr`/`ProseImg`/`ProseTable`/`ProseThead`/`ProseTbody`/`ProseTr`/`ProseTh`/`ProseTd`/`ProseA`/`ProseBlockquote`，博客原生编译产物也能走同一套复合表格与 UI 预设。

```mdx live title="原生 Markdown 路由与可移植组件实时预览"
---
title: 可移植交互文章
date: 2026-12-30
---

下方分割线与 GFM 表格均为原生 Markdown，自动路由到 `@astrafoundry/design` 原装 `Separator` 与 `Table` 套件：

---

| 写法 | 运行时渲染 | 导出静态博客 |
| :--- | :--- | :--- |
| `---` | `Separator` | 原生分割线 |
| GFM 表格 | 原装 `Table` 套件 | 标准 GFM 表格 |

<Card title="互动状态（导出静态版自动固化当前值）">
<ProgressBar label="阅读进度" bind="blogDemo" value={72} tone="result" />
<Slider label="拖动调节" bind="blogDemo" />
</Card>
```

