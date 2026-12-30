# 输入、期望树和容错样例

[项目主页](../../README.zh-CN.md) · [快速上手](../getting-started.md) · [流式与容错](../streaming.md) · [语法兼容表](../../COMPATIBILITY.md)

[解析器测试](../../tests/parser.test.ts)读取这些样例，核对结构和源码位置。[Vue 流式测试](../../tests/web/vue.test.ts)与 [React 流式测试](../../tests/web/react.test.ts)验证实例、状态与服务计数。[浏览器测试夹具](../../tests/web/fixtures/playback.ts)读取同一组原文，另给完整行程追加第二张地图和范围按钮。

## 正常输入

| 文件 | 用途 |
| --- | --- |
| [hangzhou.mdx](hangzhou.mdx) | 包含数值型属性、共享状态、地图实例 ID 和带对象参数的按钮 |
| [hangzhou.mdc](hangzhou.mdc) | 同一内容的 MDC 写法，数字和对象用冒号属性 |
| [hangzhou.tree.json](hangzhou.tree.json) | 两份输入应生成的共同语义树，不含源位置、运行时键或用户状态 |
| [layout.mdx](layout.mdx) | 内置布局与共享滑块的 MDX 写法 |
| [layout.mdc](layout.mdc) | 相同的嵌套布局和数字列数，测试与 MDX 语义树深度相等 |
| [mean-value.mdx](mean-value.mdx) | [对话组件](../chat.md)演示拉格朗日中值定理，包含九张卡片、函数图、证明流程和两种公式 |

宿主在 `components` 中注册 `Card`、`Slider`、`Button`、`Map`，在顶层 `services.geocode` 提供演示查询。解析测试只需要逻辑契约。正常行程从 `zoom = 8` 开始。比较深度相等的树时不能忽略组件孩子、数字类型、动作参数或标题层级。用户交互后树不变，状态另行断言。

## 故障输入

[recovery.json](recovery.json) 每条记录提供 `id`、`mdx`、`mdc` 和 `expect`。每种格式独立打开新会话，故障样例统一使用初值 `zoom = 13`。字符串一次追加，数组按顺序分块追加并逐次刷新。若有 `afterFirst`，在第一块提交后、下一块到达前断言。最后调用 `finish()`，让模拟服务完成，再检查 `expect`。

| 断言 | 解释 |
| --- | --- |
| `diagnostic` | 预期主要错误码。`null` 表示无活动诊断 |
| `textInOrder` | 依次可读的文字，允许中间出现回退文字 |
| `topLevelHeading` | 应为根节点直接孩子的二级标题，不能只匹配纯文本 |
| `codeContains` | 指定文字仍位于代码节点中 |
| `disabledLabel` | 文案可见但动作不可用，模拟点击不能产生请求 |
| `mounts` | 从本次会话开始累计成功挂载的指定实例数 |
| `serviceCalls` | 实际进入演示服务 `run` 的次数，包含初始定位 |
| `zoom` | 最终共享值，不能被无效输入或迟到查询改写 |

省略字段表示该用例不限制此项。对 `missing-end` 还要验证在代码或字符串内部不会错误分段。对 `duplicate-id` 检查唯一可操作的是第一张地图。对 `split-place` 再执行逐字符输入，确保只有真实闭合后才开始查询。
