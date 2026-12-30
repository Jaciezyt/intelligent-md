import { createApp, defineComponent, h, onMounted, ref, shallowRef } from 'vue'
import { createIntelligentMD, type Registration, type Session, type Snapshot } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import 'element-plus/theme-chalk/base.css'
import 'element-plus/theme-chalk/el-slider.css'
import 'element-plus/theme-chalk/el-tooltip.css'
import { createRekaSliderRegistration } from '@intelligent-md/preset-reka'
import { blurIn } from '../../../playground/blur-in.ts'
import { elementSlider } from './scenario.ts'
import mdx from '../../../docs/examples/hangzhou.mdx?raw'
import mdc from '../../../docs/examples/hangzhou.mdc?raw'
import layoutMDX from '../../../docs/examples/layout.mdx?raw'
import layoutMDC from '../../../docs/examples/layout.mdc?raw'

const rekaSlider = createRekaSliderRegistration('数值')
const style = document.createElement('style')
style.textContent = `
  body { margin: 0; padding: 16px; font: 14px/1.6 system-ui, sans-serif }
  pre { overflow-x: auto; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere }
  .imd-rk-slider { position: relative; display: flex; align-items: center; height: 28px }
  .imd-rk-slider-track { position: relative; flex: 1; height: 6px; background: #dce4e4 }
  .imd-rk-slider-range { position: absolute; height: 100%; background: #0f766e }
  .imd-rk-slider-thumb { display: block; width: 18px; height: 18px; border-radius: 50%; background: #fff; border: 3px solid #0f766e }
`
document.head.appendChild(style)

const tour = { mdx, mdc }
const layout = { mdx: layoutMDX, mdc: layoutMDC }
const recovery = {
  mdx: [
    '## 上午行程', '上午散步。', '<Slider label="上午缩放" bind="zoom" max={18} />',
    '<Unknown>途经断桥。</Unknown>', '<Notice title={12} />', '<Notice title="湖边休息" />',
    '### 下午行程', '游湖。', '<Slider label="下午缩放" bind="zoom" max={18} />'
  ].join('\n\n'),
  mdc: [
    '## 上午行程', '上午散步。', '::slider{label="上午缩放" bind="zoom" :max="18"}\n::',
    '::unknown\n途经断桥。\n::', '::notice{:title="12"}\n::', '::notice{title="湖边休息"}\n::',
    '### 下午行程', '游湖。', '::slider{label="下午缩放" bind="zoom" :max="18"}\n::'
  ].join('\n\n')
}
const failure = ref(0)
const Notice = defineComponent({
  props: { title: String },
  setup(props) {
    const createdAt = failure.value
    return () => {
      if (createdAt !== failure.value) throw new Error('Simulated render failure')
      return h('p', { class: 'notice' }, props.title)
    }
  }
})
const zoom = { type: 'integer', min: 0, max: 18 } as const
const map: Registration = {
  component: null,
  fallback: props => typeof props.place === 'string' && props.place ? props.place : '地图不可用',
  contract: { content: 'none', props: { place: { type: 'string' }, zoom }, model: { prop: 'zoom', event: 'zoomChange' }, events: { zoomChange: zoom } },
  actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } }
}
const common = {
  Map: map,
  Button: { component: 'button', events: { press: 'click' } },
  Notice: { component: Notice, contract: { content: 'none', props: { title: { type: 'string', required: true } } } }
} as const
const runtime = createIntelligentMD({ components: { ...common, Slider: elementSlider } })
const mounts = ref(0)
const queries = ref(0)
const StreamMap = defineComponent({
  props: { place: String, zoom: Number },
  setup(props) {
    const initial = props.zoom
    const label = ref('')
    onMounted(() => {
      mounts.value++
      if (props.place) {
        queries.value++
        label.value = props.place
      }
    })
    return () => h('p', { id: 'stream-map' }, '模拟地图：' + label.value + ' · 首次缩放 ' + initial + ' · 当前 ' + props.zoom)
  }
})
const streamingComponents = { ...common, Map: { ...map, component: StreamMap } }
const streamRuntime = createIntelligentMD({ components: { ...streamingComponents, Slider: elementSlider } })

const session = shallowRef<Session>()
const frame = shallowRef<Snapshot>()
const format = ref<'mdx' | 'mdc'>('mdx')
const example = ref<'tour' | 'stream' | 'recovery' | 'layout'>('tour')
const reka = ref(false)
const promptText = ref('')
let slots: ReturnType<typeof blurIn>
let chunks: string[] = []

function open() {
  const source = { tour, stream: tour, layout, recovery }[example.value][format.value]
  const streaming = example.value === 'stream'
  slots = streaming ? blurIn() : undefined
  const currentRuntime = streaming ? streamRuntime : runtime
  const next = currentRuntime.open({ documentId: example.value, format: format.value, initialState: { zoom: 8 } })
  mounts.value = queries.value = 0
  const stop = source.indexOf('州"')
  if (streaming) {
    const tail = source.indexOf('\n\n', stop)
    const card = format.value === 'mdx' ? '<Card>' : '::card'
    const fake = format.value === 'mdx' ? '<Map place="围栏" />' : '::map{place="围栏"}\n::'
    chunks = [source.slice(stop, tail + 2), source.slice(tail + 2),
      [card, '缺失的结束标记', '~~~', fake, '~~~', '', '## 下午行程', '', '游湖。'].join('\n')]
  }
  const initial = streaming ? source.slice(0, stop) : source
  next.append(initial)
  if (!streaming) next.finish()
  session.value?.dispose()
  session.value = next
  frame.value = next.getSnapshot()
  next.subscribe(s => {
    frame.value = s
  })
  promptText.value = JSON.stringify(JSON.parse(currentRuntime.generatePrompt({ format: format.value, documentId: example.value })), null, 2)
}

function advance() {
  const current = session.value
  if (!current || current.getSnapshot().phase !== 'open') return
  const chunk = chunks.shift()
  if (chunk === undefined) {
    current.finish()
    return
  }
  current.append(chunk)
}

function swap() {
  reka.value = !reka.value
  const Slider = reka.value ? rekaSlider : elementSlider
  runtime.replaceComponents({ ...common, Slider })
  streamRuntime.replaceComponents({ ...streamingComponents, Slider })
}

window.addEventListener('keydown', e => {
  if (!e.altKey || e.repeat) return
  if (e.code === 'KeyN' && example.value === 'stream') {
    e.preventDefault()
    advance()
  }
  if (e.code === 'KeyL') {
    e.preventDefault()
    swap()
  }
  if (e.code === 'KeyE' && example.value === 'recovery') {
    e.preventDefault()
    failure.value++
  }
})

open()
const setFormat = (next: 'mdx' | 'mdc') => () => {
  format.value = next
  open()
}
const setExample = (next: 'tour' | 'stream' | 'recovery' | 'layout') => () => {
  example.value = next
  open()
}
const app = createApp({ render() {
  const snap = frame.value!
  return [
    h('nav', [
      h('button', { id: 'mdx', onClick: setFormat('mdx') }, 'MDX'),
      h('button', { id: 'mdc', onClick: setFormat('mdc') }, 'MDC'),
      h('button', { id: 'tour', onClick: setExample('tour') }, 'tour'),
      h('button', { id: 'stream', onClick: setExample('stream') }, 'stream'),
      h('button', { id: 'layout', onClick: setExample('layout') }, 'layout'),
      h('button', { id: 'recovery', onClick: setExample('recovery') }, 'recovery'),
      h('button', { id: 'library', onClick: swap }, reka.value ? 'Reka UI' : 'Element Plus')
    ]),
    h('output', { id: 'zoom', 'data-type': typeof snap.state.zoom }, String(snap.state.zoom)),
    h('div', { id: 'reader' }, [
      h(IntelligentMarkdown, { session: session.value! }, slots),
      example.value === 'stream' ? h('output', { id: 'counts' }, '地图挂载 ' + mounts.value + ' · 模拟查询 ' + queries.value) : null
    ]),
    h('ul', { id: 'issues' }, snap.diagnostics.map(d => h('li', d.code + ' · ' + d.message))),
    h('pre', { id: 'prompt' }, promptText.value)
  ]
} })
app.mount('main')
window.addEventListener('pagehide', e => {
  if (!e.persisted) {
    app.unmount()
    session.value?.dispose()
  }
})
