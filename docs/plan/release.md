# Web 首版发布与验收记录

2026-12-27 · [接入指南](../../README.md) · [兼容表](../../COMPATIBILITY.md) · [规划与门槛](13-testing.md) · [性能基线](benchmark.md)

交付范围为 M0–M4（含 M3.5）的 Vue 3 Web 源码、演示、测试和文档。验收代码基于 `d49e5de`。工作区版本仍为 `0.0.0`，没有发布 npm 包或部署远程站点。

## 用户可见变化

- MDX 与 MDC 支持同一套声明式组件、默认子内容及六种内置布局。文档还在生成时即可操作已就绪控件。错误动作保留按钮文案，未知或损坏的组件局部回退。
- 滑块可以直接注册、映射字段或用包装组件转换载荷。换库保留会话值，不重建未变更的地图。最小示例无需第三方 UI 库。
- 地图提供 `flyTo` 和 `fitBounds` 两个动作，按实例 ID 路由，缩放可以与滑块共享。宿主可独立省略地图或地名服务。错误结果、失权后的回调与已取消的请求不改变视图。
- `generatePrompt` 按文档权限导出紧凑 JSON，包含逻辑属性、约束、事件和动作，不暴露控件库字段或私有服务实现。宿主负责发送模型请求。
- 演示支持连续播放、单步、暂停、截断、故障注入、切换地图实现和查看资源计数。可在开发模式下定位诊断并查看实例。

## 环境与复现

本次运行环境为 macOS arm64、Apple M5、Node.js 26.12.0、npm 11.20.0、Playwright 1.57.0、Chromium 143.0.7499.4。可从全新检出目录按以下顺序验证。浏览器已安装时，可设置 `CHROMIUM_PATH` 并跳过安装命令。

```sh
npm ci
npx playwright install chromium
npm run check
npm run test:browser
npm run build:playground
npm run --silent benchmark
npm run --silent benchmark -- --batch-kib=16
```

| 检查 | 结果 |
| --- | --- |
| `check` | 三组 TypeScript 配置通过，105 项测试全部通过 |
| `test:browser` | 14 项全部通过，覆盖 MDX、MDC、两套 UI 库和最小自定义滑块 |
| `build:playground` | 生产构建通过。用 Chromium 打开生产预览，双格式最小滑块可按键调节，Leaflet 两张地图均可挂载和关闭，开发检查区不存在 |
| 文档示例 | 提取根 README 中三段 TypeScript 代码放在同一工作区的 `playground/` 下，使用 `tsconfig.web.json` 检查通过 |
| [性能](benchmark.md) | 两种分包大小共 144 次运行、696 批提交。误执行、无关重挂载、额外查询、销毁后写回及残留活动实例均为 0 |

**干净目录复测**　从 Git 暂存区导出全部受版本控制的文件，在空目录中执行 `npm ci --offline --no-audit --no-fund`，使用本机已安装的 Chromium。类型检查、105 项测试、14 项浏览器测试、生产构建全部通过。再次运行两组性能测试，分别有 72 次运行通过副作用检查。100 KiB 的 MDC 密集控件样本，8 KiB 分包整批 P95 为 48.2 ms、峰值 53.0 ms，16 KiB 分包 P95 为 51.7 ms、峰值 59.6 ms。[首轮基线](benchmark.md)及原始数据未被复测覆盖。

**P04 独立安装**　在另一个无 `node_modules` 的检出目录中执行下列命令。验证 `vue`、`@intelligent-md/vue`、`element-plus`、`reka-ui`、`jsdom` 和 `leaflet` 均不可解析。公开入口仍可解析行程、读写 `zoom` 并销毁会话，1 项通过。该项已包含在上方 105 项中。

```sh
npm ci --omit=dev --workspace=@intelligent-md/core \
  --workspace=@intelligent-md/parser --workspace=@intelligent-md/runtime
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
for (const name of ['vue', '@intelligent-md/vue', 'element-plus', 'reka-ui', 'jsdom', 'leaflet']) {
  assert.throws(() => import.meta.resolve(name), { code: 'ERR_MODULE_NOT_FOUND' })
}
JS
node --experimental-strip-types --test tests/headless.test.ts
```

## 模块与回归矩阵

编号沿用[测试计划](13-testing.md)。同一项可能跨越几个模块，表内文件可直接定位断言。

| 模块 | 验收项 | 证据与观察 |
| --- | --- | --- |
| 01 核心协议 | P01、P02 | [核心契约](../../tests/m0-contract.test.ts)验证 JSON、必填与可空、注册错误和别名 |
| 02 解析 | P01–P03 | [解析测试](../../tests/parser.test.ts)对照手写行程树，验证数字与字符串、重复字段、表情与 CRLF 的源码范围 |
| 03 流式 | S01、S02 | [分块回归](../../tests/web/vue.test.ts)覆盖全部切点、逐字符、随机、连续字节解码、待定父容器与重复结束 |
| 04 会话 | P04、F02 | [运行时](../../tests/runtime.test.ts)验证独立状态、过期代次、回调隔离与诊断解除 |
| 05 组件注册 | U03、U04 | [注册测试](../../tests/registration.test.ts)和[事件转换](../../tests/web/vue.test.ts)覆盖直接注册、映射、数组值、错误表及错误事件 |
| 06 Vue | U01、U02、S02 | [键盘与焦点](../../tests/web/keyboard.browser.ts)验证滑块 8 → 9 → 换库 → 10、邻接错误和局部重试 |
| 07 实例动作 | A01 | [路由测试](../../tests/actions.test.ts)覆盖目标晚挂载、重复 ID、未知目标和旧处理器失效 |
| 08 服务 | A02、A05 | [服务测试](../../tests/actions.test.ts)验证两种写法、授权、额度、取消、超时、非法输出和过期结果 |
| 09 地图 | A01–A04 | [适配器测试](../../tests/web/map.test.ts)和[真实浏览器](../../tests/web/maps.browser.ts)验证晚初始化、尺寸、拖拽、范围、无服务和仅契约 |
| 10 模型输入 | G01 | [契约测试](../../tests/layout-prompt.test.ts)验证两种格式、换库一致性、递归类型、授权过滤和私有字段隔离 |
| 11 容错 | F01、F02 | [六组输入](examples/recovery.json)逐一经过[解析](../../tests/parser.test.ts)和[渲染](../../tests/web/vue.test.ts)，另核对订阅和清理函数抛错 |
| 12 演示 | S02、A02、A04 | [浏览器脚本](../../tests/web/maps.browser.ts)验证控制条、诊断定位、导出字段、手动完成与切换文档 |
| 13 测试与发布 | 全部 | [性能执行器](../../tests/web/benchmark/run.ts)、[原始数据](benchmark.jsonl)和本页记录可重复检查 |
| 14 平台边界 | P04、A04 | [无浏览器依赖入口](../../tests/headless.test.ts)与可选地图降级通过。原生框架仍在[后续评估范围](14-platforms.md) |
| 15 布局 | L01 | [语义和默认值](../../tests/layout-prompt.test.ts)、[卡片内布局](../../tests/web/vue.test.ts)、[宽窄容器和焦点](../../tests/web/keyboard.browser.ts)均覆盖双格式 |

## 地图计数

[浏览器验收](../../tests/web/maps.browser.ts)对每种格式分别运行以下两条路径。表中为**单条测试结束时的计数**。地名来自内存表。Leaflet 使用实际 SDK 和本地示意图，不发送外部瓦片请求。模拟地图用于控制失败和完成顺序。

| 格式与视图 | 挂载 / 销毁 | 查询 / 取消 / 最终返回或抛错 | 成功平移 | 尺寸更新 | 关闭后请求 / 监听 / 处理器 / 实例 |
| --- | --- | --- | ---: | ---: | --- |
| MDX · Leaflet | 2 / 2 | 2 / 0 / 2 | 2 | 2 | 0 / 0 / 0 / 0 |
| MDC · Leaflet | 2 / 2 | 2 / 0 / 2 | 2 | 2 | 0 / 0 / 0 / 0 |
| MDX · 本地模拟 | 2 / 2 | 9 / 4 / 9 | 3 | 2 | 0 / 0 / 0 / 0 |
| MDC · 本地模拟 | 2 / 2 | 9 / 4 / 9 | 3 | 2 | 0 / 0 / 0 / 0 |

模拟服务故意在取消后继续完成，以确认旧响应不会移动地图。`settled` 包含取消后才完成的请求。平移仅统计适配器的 `panTo` 调用。尺寸更新次数受浏览器调度影响，验收依据是容器实际宽度、视图状态和关闭后的资源数。

## 兼容性与回退

1. **文档输入**　仅承诺[兼容表](../../COMPATIBILITY.md)中的块级子集。新增解析额度可能让超长输入局部转成静态文本。检查诊断位置后，按宿主预算调整 `limits` 并重新打开文档。任意中间编辑没有节点复用保证。
2. **切回旧控件**　保留原始组件表和实现引用，调用 `runtime.replaceComponents({ ...components, Slider: elementSlider })`。组件名与逻辑契约须保持一致。错误映射在提交前被拒绝。对比 `68753ca` 与 `d49e5de`，两套滑块实现与两份杭州输入均无变化，当前浏览器脚本已覆盖这两套实现。
3. **缩小能力范围**　地图不可用时改为 `Map: { ...mapContract, component: null }`。更换服务集合或禁用默认布局时用新配置创建运行时，如 `layouts: false`。保留宿主原文和已校验的状态，关闭旧会话，打开新会话再输入文档，重新导出模型契约。不要重放历史点击。
4. **回退代码**　需要对照旧版本时，用 `git worktree add --detach ../intelligent-md-before-map 9d02fa5` 创建独立目录，在其中运行 `npm ci` 和 `npm run check`。该版本有布局与契约导出，尚无本次地图实现。若需 M2 版本可在另一目录检出 `68753ca`。回退部署时将宿主固定到已验证的提交并重新构建，不改写主分支历史。

**限制**　浏览器验收仅覆盖上述 Chromium 环境。未验证外部地名供应商、生产瓦片、其他浏览器和原生 SDK。首版按批重解析，首轮 100 KiB 密集控件的 8 KiB 分包 MDC 整批 P95 为 48.9 ms，最长 54.5 ms。建议先按实际组件库与设备复测，再决定批量和输入预算。
