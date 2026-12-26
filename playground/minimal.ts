import { createApp, defineComponent, h, shallowRef } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import './style.css'

// No library mapping: the control already accepts value and emits a number on change.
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
const runtime = createIntelligentMD({ components: { Slider: AppSlider } })
const format = new URLSearchParams(location.search).has('mdc') ? 'mdc' : 'mdx'
const session = runtime.open({ format, documentId: 'example', initialState: { zoom: 8 } })
session.append(format === 'mdx' ? '<Slider label="缩放" bind="zoom" max={18} />'
  : '::slider{label="缩放" bind="zoom" :max="18"}\n::')
session.finish()

const zoom = shallowRef(session.getSnapshot().state.zoom)
session.subscribe(snapshot => { zoom.value = snapshot.state.zoom })
const app = createApp({ render: () => [
  h('header', [h('strong', 'intelligent-md'), h('a', { href: './' }, '返回控件与布局 →')]),
  h('h1', '自定义滑块'),
  h('section', [h('div', { class: 'tools' }, [
    h('span', '当前缩放'), h('output', String(zoom.value)),
    h('a', { href: format === 'mdx' ? '?minimal&mdc' : '?minimal' }, format === 'mdx' ? '切换到 MDC' : '切换到 MDX')
  ]), h(IntelligentMarkdown, { session })])
] })
app.mount('main')
window.addEventListener('pagehide', event => {
  if (!event.persisted) { app.unmount(); session.dispose() }
})
