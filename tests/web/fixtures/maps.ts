import { createApp, h, ref, shallowRef } from 'vue'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import type { DocNode, DocumentTree, RangeInSource } from '@intelligent-md/core'
import 'element-plus/theme-chalk/base.css'
import 'element-plus/theme-chalk/el-slider.css'
import 'element-plus/theme-chalk/el-tooltip.css'
import { blurIn } from '../../../playground/blur-in.ts'
import { playback, type Format } from './playback.ts'
import { scenario } from './scenario.ts'

const style = document.createElement('style')
style.textContent = `
  body { margin: 0; font: 14px/1.5 system-ui, sans-serif; padding: 12px }
  .imd-map > div { height: 240px; width: 100%; border: 1px solid #cbd5e1 }
  textarea[aria-label="文档源码"] { display: block; width: 100%; box-sizing: border-box; margin: 8px 0 }
`
document.head.appendChild(style)

const query = new URLSearchParams(location.search)
const format = ref<Format>(query.has('mdc') ? 'mdc' : 'mdx')
const provider = ref(query.has('leaflet') ? 'leaflet' : 'local')
const basemap = ref<'offline' | 'osm'>(query.has('osm') ? 'osm' : 'offline')
const capability = ref(['offline', 'null', 'fail'].find(name => query.has(name)) ?? 'normal')
const strategy = ref(query.has('stream') ? 'preset' : 'once')
const sample = ref('tour')
const customSource = ref<string | null>(null)
const hidden = ref(false)
const playing = ref(false)
const step = ref(0)
const offset = ref(0)
const selected = ref('')
const highlight = ref<RangeInSource>()
const previous = ref('')
function createScenario(mode: string) {
  const zoom = Number(query.get('zoom')) || (sample.value === 'tour' ? 8 : 13)
  return scenario(format.value, provider.value, capability.value, mode, { zoom, osm: basemap.value === 'osm' })
}
const run = shallowRef(createScenario('normal'))
const frame = shallowRef(run.value.session.getSnapshot())
let data = playback(format.value, sample.value, strategy.value)
let slots: ReturnType<typeof blurIn>
let timer: number | undefined
function pause() {
  window.clearInterval(timer)
  playing.value = false
}
function close() {
  pause()
  run.value.dispose()
}
function next() {
  if (frame.value.phase !== 'open') return
  const chunk = data.chunks[step.value++]
  offset.value += chunk.length
  run.value.session.append(chunk)
  if (step.value === data.chunks.length) finish()
  else run.value.session.flush()
}
function finish() {
  pause()
  run.value.session.finish()
}
function play() {
  pause()
  playing.value = true
  timer = window.setInterval(next, strategy.value === 'character' ? 24 : 420)
}
function reset(first = false, keepCustom = false) {
  if (!first) {
    close()
    previous.value = JSON.stringify(run.value.metrics())
    run.value = createScenario(run.value.fault.value)
  }
  if (!keepCustom) customSource.value = null
  selected.value = ''
  highlight.value = undefined
  hidden.value = false
  step.value = offset.value = 0
  data = customSource.value !== null
    ? { source: customSource.value, chunks: [customSource.value] }
    : playback(format.value, sample.value, strategy.value)
  slots = strategy.value === 'once' ? undefined : blurIn()
  frame.value = run.value.session.getSnapshot()
  run.value.session.subscribe(value => {
    frame.value = value
  })
  next()
}
reset(true)
window.addEventListener('pagehide', event => {
  if (!event.persisted) close()
})

function record(action: string) {
  run.value.interactions.push(action)
}
function download() {
  const { fault, metrics, interactions } = run.value
  const evidence = { sample: sample.value, format: format.value, strategy: strategy.value, service: { capability: capability.value, mode: fault.value, provider: provider.value }, interactions, counts: metrics() }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(evidence, null, 2)], { type: 'application/json' }))
  link.download = 'intelligent-md-run.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function select<T extends string>(label: string, current: { value: T }, items: Record<T, string>, restart = true) {
  return h('label', [label, h('select', {
    'aria-label': label,
    value: current.value,
    onChange(e: Event) {
      current.value = (e.target as HTMLSelectElement).value as T
      if (restart) reset()
      else record('mode:' + current.value)
    }
  }, Object.keys(items).map(k => h('option', { value: k }, items[k as T])))])
}
const tool = (label: string, fn: () => void, disabled = false) => h('button', {
  onClick() {
    record(label)
    fn()
  },
  disabled
}, label)
const dump = (v: unknown) => JSON.stringify(v, null, 2)
function componentAt(tree: DocumentTree, path: string) {
  let node: DocumentTree | DocNode = tree
  for (const [, index] of path.matchAll(/\.children\[(\d+)\]/g)) {
    if (!('children' in node) || !node.children[+index]) return
    node = node.children[+index]
  }
  return node.type === 'component' ? node : undefined
}
function inspect() {
  const { session, events, swapped } = run.value
  const { nodes, tree, state, diagnostics } = frame.value
  const range = highlight.value
  const source = data.source
  const entry = Object.entries(nodes).find(([, n]) => n.key === selected.value)
  let details = '点击文档中的控件查看实例'
  const node = entry && componentAt(tree, entry[0])
  if (node && entry) {
    const info = entry[1]
    const instance = session.instances().find(item => item.key === info.key)
    const implementation = node.name === 'Slider' ? (swapped.value ? 'Native' : 'Element Plus')
      : node.name === 'Map' ? provider.value : String(session.binding(node.name).component)
    details = dump({ name: node.name, implementation, bind: node.bind, value: node.bind && state[node.bind], mounts: instance?.generation, key: info.key, version: info.version })
  }
  return h('details', { id: 'debug' }, [
    h('summary', '检查文档与实例 · ' + diagnostics.length + ' 条诊断'),
    h('pre', { id: 'selection' }, details),
    ...diagnostics.map(d => h('button', { onClick: () => { highlight.value = d.range } }, d.code)),
    h('pre', { id: 'source' }, range ? [source.slice(0, range.start), h('mark', source.slice(range.start, range.end)), source.slice(range.end)] : source),
    h('details', [h('summary', '事件与上一轮计数'), h('pre', events.join('\n') + '\n' + previous.value)])
  ])
}
function track(e: Event) {
  const el = (e.target as Element).closest<HTMLElement>('[data-imd-key]')
  if (!el) return
  selected.value = el.dataset.imdKey!
  const key = e instanceof KeyboardEvent ? e.key : 'click'
  if (key === 'click' || /^(Arrow\w+|Home|End|Enter| )$/.test(key)) {
    const index = [...document.querySelectorAll('[data-imd-key]')].indexOf(el)
    const controls = [...el.querySelectorAll('button,a')]
    record(index + ':' + key + ':' + controls.indexOf((e.target as Element).closest('button,a')!))
  }
}
function basemapPicker(r: ReturnType<typeof scenario>) {
  if (provider.value !== 'leaflet') return null
  return h('label', ['底图', h('select', {
    'aria-label': '底图',
    value: basemap.value,
    onChange(e: Event) {
      basemap.value = (e.target as HTMLSelectElement).value as 'offline' | 'osm'
      r.online.value = basemap.value === 'osm'
    }
  }, [h('option', { value: 'offline' }, '离线示意图'), h('option', { value: 'osm' }, 'OpenStreetMap')])])
}
function editorControls(r: ReturnType<typeof scenario>) {
  const items = []
  if (r.tileFailed.value) items.push(h('p', { role: 'status', class: 'tile-error' }, '在线底图加载失败'))
  if (query.has('editor')) {
    items.push(h('textarea', {
      'aria-label': '文档源码',
      rows: 4,
      value: customSource.value ?? data.source,
      onInput(e: Event) {
        customSource.value = (e.target as HTMLTextAreaElement).value
        reset(false, true)
      }
    }))
  }
  return items
}
const app = createApp({ render() {
  const r = run.value
  const current = frame.value
  const ended = current.phase !== 'open'
  const closed = current.phase === 'disposed'
  void r.pulse.value
  const metrics = r.metrics()
  return [
    h('nav', { class: 'config' }, [
      select('格式', format, { mdx: 'MDX', mdc: 'MDC' }),
      select('样例', sample, { tour: '杭州行程', 'missing-end': '漏闭合', 'unknown-wrapper': '未知组件', 'bad-action': '错误参数', 'code-only': '代码围栏', 'split-place': '地点截断', 'duplicate-id': '重复 ID' }),
      select('分包', strategy, { once: '整篇', preset: '预设断点', character: '逐字符', seeded: '随机 · 42' }),
      select('地图', provider, { local: '本地模拟', leaflet: 'Leaflet' }),
      basemapPicker(r),
      select('能力', capability, { normal: '完整', offline: '无地名服务', null: '仅保留契约', fail: '首次挂载失败' }),
      select('查询模式', r.fault, { normal: '正常', slow: '慢响应', timeout: '超时', invalid: '非法坐标', empty: '查无结果', manual: '手动完成' }, false)
    ]),
    h('nav', { class: 'playbar' }, [
      tool('单步', next, ended || playing.value), tool(playing.value ? '暂停' : '播放', playing.value ? pause : play, ended),
      tool('结束', finish, ended), tool(closed ? '重新打开' : '重置', () => reset()),
      tool('换库', r.swap, closed), tool(hidden.value ? '展开' : '隐藏', () => { hidden.value = !hidden.value }, closed),
      tool('关闭', close, closed), tool('导出记录', download),
      ...Array.from(r.waiting.keys(), n => tool('完成 #' + n, () => r.complete(n)))
    ]),
    h('div', { class: 'progress' }, [
      h('span', { id: 'position' }, (closed ? '已关闭' : ended ? '已结束' : '输入中') + ' · ' + offset.value + ' / ' + data.source.length),
      h('span', { id: 'state' }, '缩放 ' + (current.state.zoom ?? '—') + ' · ' + (r.swapped.value ? 'Native' : 'Element Plus'))
    ]),
    ...editorControls(r),
    !closed ? h('section', { style: { display: hidden.value ? 'none' : '' }, onClick: track, onKeydown: track },
      [h(IntelligentMarkdown, { session: r.session }, slots)]) : null,
    h('details', [h('summary', '资源计数'), h('pre', { id: 'metrics' }, dump(metrics))]),
    inspect()
  ]
} })
app.mixin({
  mounted() {
    if (this.$options.name === 'IntelligentControlAttempt') {
      queueMicrotask(() => {
        run.value.pulse.value++
      })
    }
  }
})
app.mount('main')
