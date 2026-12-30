# 语法兼容表

宿主显式选择 `'mdx'` 或 `'mdc'`。本项目支持两者的**声明式块级子集**。解析器读取注册契约，不编译文档、不执行 JavaScript、不加载 UI 库。两种格式生成同一类语义树。原文位置单独保存，偏移量以原始字符串的 UTF-16 码元计，范围为左闭右开。

[快速上手](docs/getting-started.md) · [布局与方言](docs/markdown.md) · [双格式输入与手写期望树](docs/examples/README.md) · [故障输入](docs/examples/recovery.json) · [流式与容错指南](docs/streaming.md)

## 输入约定

组件标记从行首开始。MDX 开始标签可以在组件名后、属性间及 `>` 或 `/>` 前换行，属性续行允许缩进。建议子内容和结束标记各占一行。组件名、字段和可用动作以宿主注册表为准。以下单个属性片段假定对应契约已声明该类型。

| 用例 | MDX | MDC | 结果 |
| --- | --- | --- | --- |
| 正文 | `## 行程`、`**西湖**`、`~~旧~~`、`![图](url)`、GFM 表格与任务列表 | 同左；图片还支持 `![图](url){width="480" height="300"}` | 标题、段落、列表、任务列表、表格、图片（含可选宽高）、引用、强调、删除线、分隔线、换行、链接、行内和块代码 |
| Frontmatter | 文件开头 `---\ntitle: ...\n---` | 同左 | 解析到 `tree.frontmatter`，流式阶段静默等待闭合 |
| 数学 | `$\xi$`、独占一行的 `$$x^2$$`、前后两行 `$$` 包围的多行公式 | 同左 | `inlineMath` 与 `math`，原样保留 TeX，代码内不转换 |
| 独立组件 | `<Slider />` | `::slider` 后另起一行 `::` | 注册过的 `Slider` |
| 嵌套 | `<Card>` 内放 `<Slider />`，以 `</Card>` 闭合 | 标准 `@nuxtjs/mdc` 外层多冒号（`:::card` 包 `::slider`），亦兼容内层递增 | 按源顺序保留默认子内容 |
| 字符串 | `place="杭州"` | `place="杭州"` | 保留字符串，`min="0"` 也仍为字符串 |
| 数字、布尔 | `min={0}`、`wrap={false}` | `:min="0"`、`:wrap="false"` | 数字 0、布尔值 false |
| 复合值 | `args={{"place":"西湖"}}` | `:args='{"place":"西湖"}'` | 对象、数组递归按契约校验，只有可空字段接受 `null` |
| 共享值 | `bind="zoom"` | 同左 | 只允许声明了模型的组件读写，受值域和步长约束（默认 `bindingFallback: 'snap'` 自动对齐同键数值步长/范围并吸附偏移写入，可切 `'keep'` 或 `'strict'`） |
| 实例动作 | `action="travel-map.flyTo"` | 同左 | `args` 按目标动作校验，目标就绪并获准后响应点击 |
| 非法表达式 | `min={1+1}` | `:min="1+1"` | 记录诊断，不执行。可选字段有默认值时按规则回退 |
| 字段冲突 | `min={0} min={1}` | `min="0" :min="1"` | 在归一化后的重复字段处报告冲突 |
| 代码中的伪标签 | 围栏中的 `<Slider />` | 围栏中的 `::slider` | 仅作代码展示，不分配实例 |
| 缺失闭合 | 缺 `</Card>` | 缺结束行 `::` | 输入期间待定，结束后局部回退并尝试恢复后续独立标题 |

- MDX 使用大写开头的组件名。已注册的标准布局也可写成 `<stack>`、`<grid>` 等小写别名，开始和结束标签保持一致（导出为标准 MDX 时统一转为 PascalCase 并自动补齐块级空行与正文转义）。MDC 使用短横线名称，同时支持标准 `@nuxtjs/mdc` 的外层多冒号嵌套（`::::stack` → `:::row` → `::box`）与流式内层递增写法，导出时统一输出标准外层多冒号格式。字段可按规范名或短横线形式匹配。`id`、`bind`、`action` 和 `args` 由运行时处理。
- `content` 的值为 `none`、`inline` 或 `blocks`。按钮使用单段行内内容，内嵌链接和控件不会在按钮内再挂载。卡片和布局容器可包含块级子内容。[布局属性](docs/markdown.md#1-内置布局layouts)有显式取值范围。
- 原始 HTML 按静态内容处理，不通过 `innerHTML` 注入；仅安全白名单内的静态 `<img src alt title width height />` 会与 Markdown `![alt](url)` 及 MDC 尺寸后缀 `![alt](url){width="480" height="300"}` 统一解析为 `image` 节点（含 `on*`、`style` 或未知属性时回退为纯文本）。链接与图片默认支持 HTTP(S) 与相对地址，拒绝协议相对地址和不支持的协议；宿主可通过 `images` 开关关闭图片或提供自定义 URL Resolver，也可通过 `markdown` 路由表（`hr`/`img`/`table`/`thead`/`tbody`/`tr`/`th`/`td`/`a`/`blockquote`/`callout`/`kbd`/`mark`/`code`/`checkbox` 共 15 项）把原生 Markdown 元素直接路由到已绑定的 UI 组件（带热换库与自动回退）。未映射的 Markdown 节点保留原文。
- 可选 `dialects` 扩展默认除 `codeMeta` 外均关闭（可通过布尔值或逐项配置按需开启）；开启后支持 GitHub Alerts（`> [!NOTE]`）、Obsidian Callouts（含自定义标题与 `+/-` 折叠）、MDX 下的 Docusaurus / VitePress `:::type` 容器、MkDocs `!!!` / `???` 提示块、粗体前缀 Callout（`> **Note:**`）、`<kbd>` 按键、`==mark==` 高亮与 GFM 自动链接字面量（`autolinkLiterals`：裸 URL、`www.` 与邮箱），详见[布局与方言](docs/markdown.md)。
- 不支持任意 JSX、导入模块、命名空间、展开属性、函数、变量求值、MDC 组件 YAML、具名插槽或内联组件扩展。文档无需编写脚本。`generatePrompt` 导出当前可用的[字段和类型](docs/actions-services.md#4-导出组件契约与大模型流式集成)。

## 解析与流式额度

`@intelligent-md/parser` 的 `parse({ source, format, catalog, final, limits })` 接受纯契约数组 `catalog`，可用 `runtime.contracts`。返回 `tree`、`ranges`、`pending` 和 `diagnostics`。在流式会话中把相同的可选 `limits` 传给 `runtime.open`。每项均须为正安全整数。

| 字段 | 默认值 | 到达限制后的行为 |
| --- | ---: | --- |
| `maxInputLength` | 1,048,576 | 前缀按未结束的输入解析，超出部分保留静态文字并报告 `INPUT_LIMIT` |
| `maxDepth` | 100 | 最多允许 100 层组件，超深组件局部回退并报告 `INVALID_NESTING` |
| `maxAttributeLength` | 65,536 | 单个组件的属性片段过长时报告 `ATTRIBUTE_LIMIT` |
| `maxPendingLength` | 65,536 | 待定片段过长时暂作原文展示，报告 `PENDING_LIMIT`，后续可以重新解析 |

长度单位均为 UTF-16 码元。超出解析前缀的原文仍由会话保存和显示。宿主还需按自己的资源预算限制网络字节量和累计输入。流式接口只接受新增文本，不提供任意位置编辑时的实例保持保证。

## 容错与降级

- `Stack`、`Row`、`Grid`、`Box` 与通过 `createIntelligentMD` 注册且不声明 `services`、`actions`、`requires` 的组件**默认开启 `preview: true`**（可显式传 `preview: false` 关闭）。块容器与行内容器通过开始标签校验后即可展示已收到的子内容；`pending` 只记录此类容器的开始标记，闭合时保留视图和局部状态，流被截断时 `UNCLOSED_COMPONENT` 的恢复方式为 `keep`。
- MDX 和 MDC 中不声明外部 `services`、`actions`、`requires` 的组件也可进一步开启 `preview: 'partial'`（或 `{ partial: true, atomic?: string[], require?: string[] }`）进行开始标签内的全字段渐进预览：无需等待必填属性全部到达或特定顺序，安全解析已闭合属性、`bind` 与未闭合字符串/数组/对象前缀，并在标签闭合前透传 `streaming` 状态（不提前写入共享状态或误报 `INVALID_BINDING`）；指定 `require` 时，在最小就绪属性到达前自动走 `placeholders`/`skeleton`，满足后再挂载真实组件。也兼容既有的 `preview: { items: 'steps' }` 逐项预览。
- 带 `services`、`actions`、`requires` 或自身标签尚未闭合的组件在边界确认前不会挂载真实实例或调用服务；解析器在 `Snapshot.placeholders` 中保留精确插入位置与安全的展示属性，宿主可通过注册项 `skeleton` 或 `<IntelligentMarkdown :skeleton="true" />` 在原位渲染骨架占位。
- 在未闭合的内置布局或开启 `preview` 的容器内，自身已完整闭合且不声明外部服务/动作的本地控件可按源码顺序提前挂载并保持身份稳定；带 `services`、`actions`、`requires` 的组件仍等待所有祖先闭合。未开启预览的容器仍等待完整边界。未知组件提取可读静态内容。非法布局展示属性尽可能回退到默认值并保留子内容。
- `parse` 和 `runtime.open` 可显式传入 `recoverDisplayProps: true`，仅为纯展示组件修复常见 MDC 类型标记和行内公式转义错误。默认关闭。修复后仍校验类型和取值范围，并保留原始偏移与 `RECOVERED_PROP` 警告。`id`、`bind`、`action`、`args` 不参与修复。详见[展示属性容错](docs/streaming.md#4-展示属性容错recoverdisplayprops)。
- 行内公式不跨行，定界符内侧无空格。转义美元符号用 `\$`。缺少结束行的块级公式在输入结束后保留原文并报告 `UNCLOSED_MATH`。渲染端加载失败或无效 TeX 仅影响该公式。详见[公式接入](docs/getting-started.md#6-数学公式样式)。
- 重复 ID 不覆盖已确认的实例。找不到目标、动作参数错误或依赖缺失时禁用相应操作。按钮文本、相邻控件与后续标题继续显示。
- 已注册地图但 `component: null` 时保留地点摘要。只有地名服务缺失时仍能手动缩放、执行 `fitBounds`。失败的定位不改变当前视野，重试只重发该次查询。
- 单个自定义组件渲染失败时局部回退。订阅、诊断、清理回调相互隔离。错误通过 `onDiagnostic` 和快照暴露，详见[错误隔离与诊断](docs/streaming.md#5-错误隔离重试与诊断)。
