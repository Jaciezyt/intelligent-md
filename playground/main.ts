import { createApp, defineComponent, h, ref, shallowRef } from 'vue'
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

const tour = { mdx, mdc }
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
const session = shallowRef<Session>()
let format: keyof typeof tour = 'mdx'
let example: 'tour' | 'recovery' = 'tour'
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
function open() {
  const source = (example === 'tour' ? tour : recovery)[format]
  const next = runtime.open({ documentId: example, format, initialState: { zoom: 8 } })
  next.append(source)
  next.finish()
  session.value?.dispose()
  session.value = next
  render(next.getSnapshot())
  next.subscribe(render)
  get('source').textContent = source
  get('faults').hidden = example === 'tour'
  get('map-note').hidden = example !== 'tour'
  for (const id of ['mdx', 'mdc', 'tour', 'recovery']) {
    get(id).setAttribute('aria-pressed', String(id === format || id === example))
  }
}
function swap() {
  reka = !reka
  runtime.replaceComponents({ ...common, Slider: reka ? rekaSlider : elementSlider })
}
for (const id of ['mdx', 'mdc'] as const) get(id).onclick = () => { format = id; open() }
for (const id of ['tour', 'recovery'] as const) get(id).onclick = () => { example = id; open() }
get('library').onclick = swap
get('fault').onclick = () => { failure.value++ }
window.addEventListener('keydown', e => {
  if (!e.altKey || e.repeat) return
  if (e.code === 'KeyL') { e.preventDefault(); swap() }
  if (e.code === 'KeyE' && example === 'recovery') { e.preventDefault(); failure.value++ }
})
open()
const app = createApp({ render: () => h(IntelligentMarkdown, { session: session.value! }) })
app.mount('#reader')
window.addEventListener('pagehide', e => {
  if (!e.persisted) { app.unmount(); session.value?.dispose() }
})
