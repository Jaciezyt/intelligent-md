# 内置布局、Markdown 方言与元素路由

[快速上手](getting-started.md) · [UI 预设](presets.md) · [组件与 UI 库](components.md) · [博客站无缝移植](blog-portability.md) · [语法兼容表](../COMPATIBILITY.md) · [API 参考](api.md)

本页集中说明 `intelligent-md` 的四项文档级能力：内置响应式布局（`layouts`）、按需开启的 Markdown 方言开关（`dialects`）、安全图片策略与尺寸（`images`），以及原生 Markdown 元素到宿主 UI 组件的路由表（`markdown`）。

---

## 1. 内置布局（`layouts`）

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

## 2. Markdown 方言开关（`dialects`）

为保持与标准 CommonMark/GFM 文档的零侵入兼容，`dialects`（`DialectsConfig = boolean | DialectOptions`）采用**显式 opt-in** 设计：
- **省略 `dialects`**：退回纯净 CommonMark/GFM（默认仅开启 `codeMeta: true`，其余 8 项方言全部为 `false`）。
- **`dialects: false`**：关闭全部 9 项方言扩展（含 `codeMeta`）。
- **`dialects: true`**：开启全部 9 项方言扩展。
- **`dialects: { ... }`**：按字段精细开关；`codeMeta` 默认 `true`（仅显式传 `false` 关闭），其余字段默认 `false`。

### 全部 9 个 `DialectOptions` 标志

| 标志位 | 语法示例 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `githubAlerts` | `> [!NOTE]` / `> [!TIP]` / `> [!IMPORTANT]` / `> [!WARNING]` / `> [!CAUTION]` | `false` | GitHub Alerts 五类提示块 |
| `obsidianCallouts` | `> [!TIP]- 标题`、`> [!INFO]+`、`> [!abstract]` | `false` | Obsidian Callouts（15 种类型、30+ 别名、自定义标题与 `+`/`-` 折叠态） |
| `containers` | `:::tip 标题\n...\n:::` | `false` | Docusaurus / VitePress / VuePress 容器（**仅在 MDX 格式生效**，不影响 MDC `:::` 组件嵌套） |
| `mkdocs` | `!!! note "标题"` / `??? warning` / `???+ tip` | `false` | MkDocs / Python-Markdown 缩进式提示块 |
| `boldCallouts` | `> **Note:** ...` / `> **提示：** ...` | `false` | 经典粗体前缀提示块 |
| `kbd` | `<kbd>⌘K</kbd>` | `false` | 行内快捷键标记（解析为 `kbd` 节点） |
| `mark` | `==高亮==` 或 `<mark>高亮</mark>` | `false` | 行内高亮标记（解析为 `mark` 节点） |
| `autolinkLiterals` | `https://example.com`、`www.example.com`、`hi@example.com` | `false` | GFM 自动链接字面量（裸 URL、`www.` 域名与邮箱自动转为安全链接，代码片段内不转换） |
| `codeMeta` | ```` ```ts title="app.ts" {1,3-5} live ```` | `true` | 围栏代码块 info meta 字符串（随节点 `meta` 透传） |

### 4 层合并优先级

`dialects` 支持按以下顺序逐层浅合并（`boolean` 值整体覆盖上一层；对象逐字段覆盖已解析结果；省略则继承）：
1. `preset.dialects`（`presets` 数组从左到右合并）
2. `createIntelligentMD({ dialects })`
3. `runtime.open({ dialects })`
4. `parse({ dialects })`（独立调用 `@intelligent-md/parser` 的 `parse()` / `convert()` 时直接生效）

### 实时渲染效果示例

以下内容由本文档渲染器开启 `dialects: true` 直接实时渲染（包含 GitHub Alert、Obsidian 可折叠 Callout、`<kbd>` 与 `==highlight==`）：

> [!NOTE]
> 这是启用 `githubAlerts: true` 后的 GitHub Alert 提示块，支持 <kbd>⌘K</kbd> 快捷键与 ==highlight== 行内高亮。

> [!TIP]- 点击展开 Obsidian 可折叠提示（`obsidianCallouts: true`）
> 使用 `> [!TIP]-` 默认折叠，`> [!TIP]+` 默认展开，并在未配置自定义路由时自动降级为原生 `<details><summary>`。

---

## 3. 图片策略与尺寸（`images`）

- **安全协议白名单**：Markdown `![alt](url)` 与安全静态 `<img>` 默认仅放行 `http://`、`https://` 与相对路径，自动拦截协议相对路径（`//...`）及 `javascript:`、`data:` 等危险协议（报告 `UNSAFE_LINK` 并回退为原文）。
- **关闭或自定义策略**：通过 `images: false` 全局禁止图片，或传入自定义解析函数 `ImageResolver = (url, info) => string | boolean | null | undefined`（命中 `false`/`null`/`undefined` 或抛错时报告 `IMAGE_BLOCKED` 并回退原文）。
- **安全静态 `<img />`**：仅允许白名单属性 `src`、`alt`、`title`、`width`、`height`（出现 `on*`、`style` 或未知属性时按纯文本回退，绝不注入 `innerHTML`）。
- **MDC 尺寸后缀**：在 `format: 'mdc'` 下支持 `![alt](url){width="480" height="300"}`（也兼容 `{:width="480"}`），解析结果统一写入 `ImageNode` 的 `width` / `height` 字段。

---

## 4. 原生 Markdown 元素路由（`markdown`）

通过 `markdown` 路由表，可以将原生 Markdown 元素绑定到已注册组件名（支持 `replaceComponents` 热换库）、直接组件或带 `mapProps` / `props` / `encode` 的 `MarkdownElementSpec` 对象。共支持 **15** 个 `MarkdownElement` 键：

- **块级与表格元素**：`hr`、`img`、`table`、`thead`、`tbody`、`tr`、`th`、`td`、`blockquote`、`callout`、`code`
- **行内元素**：`a`、`kbd`、`mark`、`checkbox`（GFM 任务列表复选框，传 `{ checked, disabled }`）

```ts
const runtime = createIntelligentMD({
  components: { ElDivider, ElImage },
  markdown: {
    hr: 'ElDivider',
    img: 'ElImage',
    table: {
      component: MyDataTable,
      mapProps: ({ headers, rows, records, align }) => ({ columns: headers, data: records, align })
    },
    callout: MyCalloutCard, // 传 kind / dialect / title / titleContent / foldable
    kbd: MyKbd,             // 传 { value }
    mark: MyMark,
    checkbox: MyTaskCheckbox, // 传 { checked, disabled }
    code: MyCodeBlock       // 传 { code, lang, meta }（受 codeMeta 控制）
  }
})
```

- **安全自动路由**：未显式配置 `markdown` 时，若宿主在 `components` 中覆写了 `Divider`、注册了带 `src` 的 `Image` 或块级 `Table`（`content: 'blocks'`），对应元素会自动路由到这些组件（可传 `{ hr: false }` 单项关闭）。
- **自动回退**：若 `img` 路由组件限制了白名单或 `encode` 抛错，自动回退为原生 `<img>`；若未配置 `callout` 路由，非折叠提示自动降级为原生 `<aside data-callout="...">`，带 `foldable` 的提示自动降级为原生 `<details><summary>`。
- **博客导出同步**：`createMDXBlog` 与 `createMDCBlog` 会自动同步导出对应的 Markdown / `Prose*` 元素包装组件，详情见[博客站无缝移植指南](blog-portability.md)。
