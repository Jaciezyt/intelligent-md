# intelligent-md

把流式生成的 Markdown 和声明式组件渲染成 Vue 3 页面。读者可以在回复结束前调节滑块、缩放地图、点击定位按钮。MDX 和 MDC 使用同一份组件契约。一个组件出错时，周围的正文和正常控件仍然可用。

当前交付为 **Web 首版源码**。仓库使用私有 pnpm 工作区，包入口指向 TypeScript 源文件。下文示例在本仓库的 Vite 环境运行。尚未向 npm 发布。

[语法兼容表](COMPATIBILITY.md) · [15 个模块的设计](docs/plan/README.md) · [发布与验收记录](docs/plan/release.md) · [性能数据](docs/plan/benchmark.md)

## 运行演示

需要 Node.js 22.18.0 或更高版本和 pnpm 11.8.0。在仓库根目录执行以下命令，打开 Vite 输出的本地地址。使用演示无需模型账户、地图密钥或外部地名服务。

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

| 地址后缀 | 可以验证的行为 |
| --- | --- |
| `?minimal` 或 `?minimal&mdc` | 原生滑块，按一次右方向键，数值从 8 变成 9 |
| `/` | 切换 Element Plus 和 Reka UI，选择「内置布局」并缩窄窗口，检查导出的组件 JSON |
| `?maps&stream` | 在「单步」之前修改缩放，观察地图在属性完整后首次挂载 |
| `?maps&leaflet&stream&mdc` | 使用真实 Leaflet 和本地示意图，验证拖拽、缩放、双地图路由和关闭清理 |

[分步操作与故障重现](docs/plan/12-playground.md) 包括超时、乱序响应、缺失服务、缺少视图和语法错误。

## 最小接入

把以下代码放在仓库内由 Vite 加载的 TypeScript 入口，页面提供 `<main></main>`。完整的双格式版本见 [playground/minimal.ts](playground/minimal.ts)。

```ts
import { createApp, defineComponent, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'

const AppSlider = defineComponent({
  props: { value: Number, label: String, min: Number, max: Number, step: Number },
  emits: ['change'],
  setup(props, { emit }) {
    return () => h('input', {
      type: 'range', 'aria-label': props.label, value: props.value,
      min: props.min, max: props.max, step: props.step,
      onInput: (event: Event) => emit('change', (event.target as HTMLInputElement).valueAsNumber)
    })
  }
})

const components = { Slider: AppSlider }
const runtime = createIntelligentMD({
  components,
  onDiagnostic: ({ kind, diagnostic }) => console.log(kind, diagnostic.code, diagnostic.range)
})
const options = { format: 'mdx', documentId: 'tour' } as const
const session = runtime.open({ ...options, initialState: { zoom: 8 } })
const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
app.mount('main')

session.append('## 杭州一日游\n\n')
session.append('<Slider label="缩放" bind="zoom" max={18} />')
session.finish()

window.addEventListener('pagehide', event => {
  if (!event.persisted) {
    app.unmount()
    session.dispose()
  }
})
```

切换到 MDC 时，将 `options.format` 改成 `'mdc'`，第二段输入改成 `'::slider{label="缩放" bind="zoom" :max="18"}\n::'`。在单页应用中，页面组件卸载时也要释放自己创建的会话。

### 组件、绑定和服务分别管什么

| 配置 | 负责的事 | 例子 |
| --- | --- | --- |
| `components.Slider` | 把文档里的逻辑组件接到宿主控件，按需转换属性和事件 | `value` 传给 `modelValue`，`update:modelValue` 转成 `change` |
| 文档里的 `bind="zoom"` | 在会话里读写名为 `zoom` 的值 | 滑块和地图共享数字。更换滑块后数值保留 |
| `components.Map.actions` | 规定指定实例可接收的动作与参数 | `action="travel-map.flyTo"` 只路由到该 ID 的就绪地图 |
| `services.geocode` | 宿主提供可选的外部查询和输入输出校验 | 把「西湖」解析为坐标。普通滑块无需服务 |

`Slider`、`Card`、`Button` 已有逻辑契约，仍需提供视图。接口匹配时直接注册控件。其他组件可用 `{ component, contract }` 声明属性、内容、事件和模型。详见[组件注册与转换器](docs/plan/05-components.md)。

换库时只有 `Slider` 的实现需要改变。`replaceComponents` 接受**完整的宿主组件表**，要求名称集合与逻辑契约保持一致。以下代码接上面的最小示例。地图等未变化的实现保持原引用，不会跟着滑块重建。

```ts
import { elementSlider } from '@intelligent-md/components/element'
import { rekaSlider } from '@intelligent-md/components/reka'
import 'element-plus/theme-chalk/el-slider.css'
import 'element-plus/theme-chalk/el-tooltip.css'
import '@intelligent-md/components/reka.css'

runtime.replaceComponents({ ...components, Slider: elementSlider })
// 点击切换按钮时调用
function useReka() {
  runtime.replaceComponents({ ...components, Slider: rekaSlider })
}
```

### 模型输入与布局

`runtime.generatePrompt(options)` 同步返回紧凑 JSON 字符串，直接描述可用组件、属性类型、默认值、约束、事件和动作参数。导出使用与会话相同的 `format` 和 `documentId`，按宿主授权过滤能力。UI 库字段、服务实现和当前文档内容不会写入结果。示例可用 `JSON.parse(runtime.generatePrompt(options)).components.Slider.props` 查看。见[导出格式](docs/plan/10-prompt.md)。

默认提供 `Stack`、`Row`、`Grid`、`Box`、`Spacer` 和 `Divider`。支持块级子内容的组件可以包含布局。下面的卡片还需注册 `Card: { component: 'div', preview: true }`。列数为 1 到 6，容器变窄时自动减少列数。间距和对齐使用枚举。可在创建运行时时传 `layouts: false` 关闭内置布局。

```mdx
<Card>
<Grid columns={2} gap="md">
<Box padding="sm">
### 上午
断桥
</Box>
<Box padding="sm">
### 下午
西湖
</Box>
</Grid>
<Slider bind="zoom" label="缩放" max={18} />
</Card>
```

[MDX 布局](docs/plan/examples/layout.mdx) 和 [MDC 布局](docs/plan/examples/layout.mdc) 覆盖六个布局组件。

标准布局和开启 `preview: true` 的展示容器可以逐段显示内容。需要可见标题时，提供渲染 `title` 和默认插槽的视图。涉及服务、绑定和动作的组件在祖先闭合后启用。

数学正文用 `$...$`，独立公式用两行 `$$` 包围。Vue 入口引入 `import '@intelligent-md/vue/math.css'` 即可使用本地 KaTeX 样式与字体。反引号保留代码语义。见[公式语法与容错](COMPATIBILITY.md#容错与降级)。

### 可选的地图与地名服务

下面的独立配置使用 [playground/adapters.ts](playground/adapters.ts) 的离线地图。将代码放在 `playground/` 目录，配合上面的 `AppSlider` 和会话挂载方式，使用 `mapRuntime.open` 输入[杭州行程](docs/plan/examples/hangzhou.mdx)。

```ts
import { createMapView } from '@intelligent-md/components/map'
import { mapContract, placeInput, point } from '@intelligent-md/components/map-contract'
import { localMap, places } from './adapters.ts'

const mapRuntime = createIntelligentMD({
  components: {
    Slider: AppSlider,
    Button: { component: 'button', events: { press: 'click' } },
    Map: { ...mapContract, component: createMapView(localMap) }
  },
  services: {
    geocode: {
      input: placeInput,
      output: point,
      run(input, { signal }) {
        signal.throwIfAborted()
        const location = places.get((input as { place: string }).place)
        if (!location) throw new Error('PLACE_NOT_FOUND')
        return location
      }
    }
  }
})
```

- `createMapView(factory)` 接收同步或异步地图工厂。每个实例独立管理缩放、平移、尺寸监听和清理。换 SDK 时实现 [MapAdapter](packages/components/src/map.ts)，参考 [Leaflet 适配器](playground/leaflet.ts)。
- 省略 `services` 后仍能缩放并按坐标执行 `fitBounds`。设为 `Map: { ...mapContract, component: null }` 可保留地点摘要并禁用地图动作。完全省略地图注册项时按未知组件处理。
- `authorize(service, component, documentId)` 控制服务权限。策略变化后调用 `runtime.refreshPermissions()`，取消已经失去权限的调用，并为下一轮生成重新导出 JSON。默认超时 10 秒，每个运行时最多 32 个在途请求。见[服务调度](docs/plan/08-services.md)。

## 流式输入、诊断和边界

1. 每个交互视图单独 `open` 一个会话。用同一 `TextDecoder` 连续解码字节，`append` 只传新增文字。分块会合批处理，调试单步可调用 `flush()` 同步提交。最终一次 `finish()` 结束输入，已挂载控件继续工作。
2. 用 `getSnapshot()` 获取当前帧，`subscribe(listener)` 订阅后续变化并取得取消函数。`setState('zoom', 12)` 可从宿主改值。`instances()` 返回当前实例键、代次与已登记动作。会话拥有者离开时调用 `dispose()` 取消请求并释放实例。
3. 不完整的组件先等待，错误组件在本地降级。`onDiagnostic` 报告新增和解除的诊断，`getSnapshot().diagnostics` 保存当前问题。源码范围可直接用 `source.slice(start, end)` 定位。解析额度和恢复行为见[兼容表](COMPATIBILITY.md)。
4. 首版支持按尾部追加的声明式子集。任意中间编辑需另开会话并按需迁移已验证的状态。暂未提供其他渲染器、原生框架、任意 JSX 执行或具名插槽。100 KiB 密集控件仍可能掉帧，详见[基线和测量范围](docs/plan/benchmark.md)。

## 检查与构建

```sh
pnpm run check
pnpm exec playwright install chromium
pnpm run test:browser
pnpm run benchmark
pnpm run build:playground
pnpm run preview
```

已有 Chromium 时可设置 `CHROMIUM_PATH` 指向可执行文件并跳过浏览器安装。`check` 包含类型检查、无 DOM 测试与 jsdom 测试。浏览器验收与性能测试需另行运行。`preview` 使用已构建的演示页面，开发检查区仅在 `pnpm run dev` 中显示。
