import { createApp, defineComponent, h, onMounted, ref, shallowRef } from 'vue'
import { createIntelligentMD, type Registration, type Session, type Snapshot } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { elementSlider } from '@intelligent-md/components/element'
import { rekaSlider } from '@intelligent-md/components/reka'
import 'element-plus/theme-chalk/el-slider.css'
import 'element-plus/theme-chalk/el-tooltip.css'
import '@intelligent-md/components/reka.css'
import './style.css'
import mdx from '../docs/plan/examples/hangzhou.mdx?raw'
import mdc from '../docs/plan/examples/hangzhou.mdc?raw'
import layoutMDX from '../docs/plan/examples/layout.mdx?raw'
import layoutMDC from '../docs/plan/examples/layout.mdc?raw'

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
const get = (id: string) => document.getElementById(id)!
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
  contract: { content: 'none', props: { place: { type: 'string' }, zoom },
    model: { prop: 'zoom', event: 'zoomChange' }, events: { zoomChange: zoom } },
  actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } }
}
const common = {
  Map: map,
  Button: { component: 'button', events: { press: 'click' } },
  Notice: { component: Notice, contract: { content: 'none', props: { title: { type: 'string', required: true } } } }
} as const
const runtime = createIntelligentMD({ components: { ...common, Slider: elementSlider } })
// Stream-only local probe: count real view mounts separately from mock lookups.
const mounts = ref(0), queries = ref(0)
function lookup(place: string) {
  queries.value++
  return place
}
const StreamMap = defineComponent({
  props: { place: String, zoom: Number },
  setup(props) {
    const initial = props.zoom
    const label = ref('')
    onMounted(() => {
      mounts.value++
      if (props.place) label.value = lookup(props.place)
    })
    return () => h('p', { id: 'stream-map' },
      '模拟地图：' + label.value + ' · 首次缩放 ' + initial + ' · 当前 ' + props.zoom)
  }
})
const streamingComponents = { ...common, Map: { ...map, component: StreamMap } }
const streamRuntime = createIntelligentMD({ components: { ...streamingComponents, Slider: elementSlider } })
const session = shallowRef<Session>()
let format: keyof typeof tour = 'mdx'
let chunks: string[] = []
let example: 'tour' | 'stream' | 'recovery' | 'layout' = 'tour'
let reka = false
function render(frame: Snapshot) {
  const value = frame.state.zoom
  get('zoom').textContent = String(value)
  get('zoom').dataset.type = typeof value
  get('issues').replaceChildren(...frame.diagnostics.map(d => {
    const li = document.createElement('li')
    li.textContent = d.code + ' · ' + d.message + (d.range ? ' (' + d.range.start + '–' + d.range.end + ')' : '')
    return li
  }))
  get('library').textContent = reka ? 'Reka UI → 切换至 Element Plus' : 'Element Plus → 切换至 Reka UI'
}
function advance() {
  const current = session.value
  if (!current || current.getSnapshot().phase !== 'open') return
  const chunk = chunks.shift()
  if (chunk === undefined) {
    current.finish()
    get('step').hidden = true
    return
  }
  current.append(chunk)
  get('source').textContent += chunk
  if (!chunks.length) get('step').textContent = '结束输入 (Alt + N)'
}
function open() {
  const source = { tour, stream: tour, layout, recovery }[example][format]
  const streaming = example === 'stream'
  const currentRuntime = streaming ? streamRuntime : runtime
  const next = currentRuntime.open({ documentId: example, format, initialState: { zoom: 8 } })
  mounts.value = queries.value = 0
  const stop = source.indexOf('州"')
  if (streaming) {
    const tail = source.indexOf('\n\n', stop)
    const card = format === 'mdx' ? '<Card>' : '::card'
    const fake = format === 'mdx' ? '<Map place="围栏" />' : '::map{place="围栏"}\n::'
    chunks = [source.slice(stop, tail + 2), source.slice(tail + 2),
      [card, '缺失的结束标记', '~~~', fake, '~~~', '', '## 下午行程', '', '游湖。'].join('\n')]
  }
  const initial = streaming ? source.slice(0, stop) : source
  next.append(initial)
  if (!streaming) next.finish()
  session.value?.dispose()
  session.value = next
  render(next.getSnapshot())
  next.subscribe(render)
  get('source').textContent = initial
  get('reader').classList.toggle('layout-example', example === 'layout')
  get('prompt').textContent = JSON.stringify(JSON.parse(currentRuntime.generatePrompt({ format, documentId: example })), null, 2)
  get('step').hidden = !streaming
  get('step').textContent = '追加下一段 (Alt + N)'
  get('faults').hidden = example !== 'recovery'
  get('map-note').hidden = example !== 'tour'
  for (const id of ['mdx', 'mdc', 'tour', 'stream', 'layout', 'recovery']) {
    get(id).setAttribute('aria-pressed', String(id === format || id === example))
  }
}
function swap() {
  reka = !reka
  const Slider = reka ? rekaSlider : elementSlider
  runtime.replaceComponents({ ...common, Slider })
  streamRuntime.replaceComponents({ ...streamingComponents, Slider })
}
for (const id of ['mdx', 'mdc'] as const) get(id).onclick = () => { format = id; open() }
for (const id of ['tour', 'stream', 'layout', 'recovery'] as const) get(id).onclick = () => { example = id; open() }
get('library').onclick = swap
get('step').onclick = advance
get('fault').onclick = () => { failure.value++ }
window.addEventListener('keydown', e => {
  if (!e.altKey || e.repeat) return
  if (e.code === 'KeyN' && example === 'stream') { e.preventDefault(); advance() }
  if (e.code === 'KeyL') { e.preventDefault(); swap() }
  if (e.code === 'KeyE' && example === 'recovery') { e.preventDefault(); failure.value++ }
})
open()
const app = createApp({ render: () => [
  h(IntelligentMarkdown, { session: session.value! }),
  example === 'stream' ? h('output', { id: 'counts' }, '地图挂载 ' + mounts.value + ' · 模拟查询 ' + queries.value) : null
] })
app.mount('#reader')
window.addEventListener('pagehide', e => {
  if (!e.persisted) { app.unmount(); session.value?.dispose() }
})
