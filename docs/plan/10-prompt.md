# 10 从组件契约导出模型输入

[模块索引](README.md) · [核心协议](01-core.md) · [内置布局](15-layout.md)

## 1. 调用方式

```ts
import { createIntelligentMD } from '@intelligent-md/runtime'

const runtime = createIntelligentMD({ components: { Slider: AppSlider } })
const options = { format: 'mdx', documentId: 'tour' } as const
const prompt = runtime.generatePrompt(options)
const grid = JSON.parse(prompt).components.Grid
const session = runtime.open({ ...options, initialState: { zoom: 8 } })
```

`generatePrompt({ format, documentId? })` 同步返回紧凑的 JSON 字符串，可以直接交给模型。宿主单独提供业务目标和状态初值。导出过程不读取会话正文、不发送请求、不调用服务实现。授权策略依赖文档时，传入与 `open` 相同的 `documentId`。省略时以空字符串检查授权。

## 2. 输出结构

| 字段 | 来源 |
| --- | --- |
| `format` | `mdx` 或 `mdc` |
| `syntax` | 块级标签、字符串和 JSON 属性的格式模板，`indent: 0` 表示标签从行首开始。`math.inline` 是 `$...$`，`math.display` 是 `$$\n...\n$$` |
| `attributes` | 保留属性 `id`。存在双向值时加 `bind`，同时存在 `press` 事件与可用动作时加 `action`、`args` |
| `components` | 以对应语法的标签名为键。MDX 使用 `Grid`、`DataList`，MDC 使用 `grid`、`data-list` |

以下是 `components.Grid` 的完整内容，已展开缩进。

```json
{
  "content": "blocks",
  "props": {
    "columns": { "type": "integer", "min": 1, "max": 6, "default": 1 },
    "gap": { "type": "enum", "values": ["none", "xs", "sm", "md", "lg", "xl"], "default": "md" }
  }
}
```

每项都有 `content` 和 `props`。按需增加 `model`、`events` 和 `actions`。字段使用 [Shape](01-core.md) 声明，保留必填、可空、枚举、默认值、数值范围、字符串及数组长度、数组元素和嵌套对象字段。组件按规范名排序，字段按键排序。导出逻辑名称 `value` 和 `change`，换 UI 库不会改变相同契约的输出。

`runtime.contracts` 用于本地解析与检查，含完整的注册声明。给模型的 JSON 只包含公开字段，省略自然语言说明、样例、视图、`preview`、映射、转换器、服务名及实现。枚举和默认值会公开，宿主应只在其中填写可提供给模型的数据。

## 3. 能力过滤

1. 读取当前注册表。跳过 `component: null` 以及无法用所选格式表达的名称。默认包含六个布局组件。设置 `layouts: false` 且未注册其他组件时，结果为 `{"format":"mdx","components":{}}` 或对应 MDC 对象。
2. 根据 `requires.props` 和 `requires.actions`，逐项检查服务是否已声明、已提供且获准。缺失可选属性时只删该字段。丢失必填属性时省略整个组件。模型值属性被过滤时也省略对应的 `model` 和事件。
3. 例如 `geocode` 未获准时，`Map` 仍保留 `zoom` 与 `fitBounds`，省略 `place` 与 `flyTo`。地图没有视图时省略整个 `Map`。
4. 换库、权限变化或切换文档后重新调用。运行时仍会在实际执行时检查目标、参数和权限。

## 4. 验证

运行 `pnpm run check`，查看 [G01 测试](../../tests/layout-prompt.test.ts)。运行 `pnpm run dev`，在演示页切换 MDX 和 MDC，展开「模型输入 · 组件契约 JSON」查看当前注册表的导出结果。
