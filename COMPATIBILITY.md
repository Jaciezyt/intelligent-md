# intelligent-md · M0 兼容表

Node 22.18+，在根目录运行 npm ci 和 npm run check。入口为 @intelligent-md/parser 的 parse({ source, format, catalog, final })；格式由宿主指定，组件及属性以 catalog 为准。以下属性片段放在已注册的块级组件上。

| 用例 | MDX | MDC | 预期 |
|---|---|---|---|
| Markdown | ## 行程、**西湖** | 同左 | 保持标题、强调等结构 |
| 独立组件 | <Slider /> | ::slider 后另起一行 :: | Slider |
| 嵌套 | Card 内放 Slider | ::card 内放 :::slider，逐层闭合 | 直接子节点按原顺序排列 |
| 字符串 | place="杭州" | place="杭州" | 保持字符串 |
| 数字 | min={0} | :min="0" | 数字 0；普通 min="0" 不是数字 |
| JSON | args={{"place":"西湖"}} | :args='{"place":"西湖"}' | 按契约校验，不求值 |
| 非法表达式 | min={1+1} | :min="1+1" | 局部诊断，不执行 |
| 字段冲突 | min={0} min={1} | min="0" :min="1" | 归一后报冲突，不静默覆盖 |
| 围栏代码 | 围栏内的 <Slider /> | 围栏内的 ::slider | 只保留代码 |
| 缺失闭合 | 缺 </Card> | 缺结束行 :: | 结束输入后诊断，恢复后续标题与正文 |

[嵌套示例](docs/plan/02-parser.md) · [双格式输入、手写树与故障集](docs/plan/examples/README.md) · [解析测试](tests/parser.test.ts)

范围为原字符串 UTF-16 左闭右开偏移。仅承诺声明式块级子集，不承诺任意 JSX、动态绑定、具名插槽或完整流式会话。挂载、服务、交互不属于 M0 的测试结果。
