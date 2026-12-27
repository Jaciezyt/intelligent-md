import { createApp, defineComponent, h, nextTick, onMounted, onUnmounted } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown, useInstanceContext } from '@intelligent-md/vue'
import { mapContract } from '@intelligent-md/map/contract'

type Format = 'mdx' | 'mdc'
type Kind = 'text' | 'controls' | 'code' | 'broken'
export type Sample = { format: Format; kind: Kind; kib: number; batchKiB: number }
export type Measurements = Awaited<ReturnType<typeof measure>>
declare global { interface Window { measure: typeof measure } }

function source({ format, kind, kib }: Sample) {
  // ASCII fixes UTF-8 byte counts and code-unit offsets for all batches.
  const mdx = format === 'mdx'
  const probe = mdx ? '<Map place="initial" />' : '::map{place="initial"}\n::'
  const header = '## Travel\n\n' + probe + '\n\n'
  const size = kib * 1024 - header.length
  const paragraph = 'Walk around the lake. Follow the west shore, then turn north.\n\n'
  const slider = mdx ? '<Slider min={0} max={18} value={8} />\n\n' : '::slider{:min="0" :max="18" :value="8"}\n::\n\n'
  const fill = (n: number) => paragraph.repeat(Math.ceil(n / paragraph.length)).slice(0, n)
  switch (kind) {
    case 'controls': return { input: header + slider.repeat(Math.floor(size / slider.length)) + 'x'.repeat(size % slider.length), sliders: Math.floor(size / slider.length) }
    case 'code': {
      const content = probe + '\n'
      return { input: header + '~~~txt\n' + content.repeat(Math.ceil(size / content.length)).slice(0, size - 11) + '\n~~~', sliders: 0 }
    }
    case 'broken': {
      const broken = '\n\n' + (mdx ? '<Card>\n' + probe : '::card\n:::map{place="ignored"}\n:::') + '\n\n## Afternoon\n\n'
      const left = Math.floor(size / 2)
      return { input: header + fill(left) + broken + fill(size - left - broken.length), sliders: 0 }
    }
    case 'text': return { input: header + fill(size), sliders: 0 }
  }
}

function frame() {
  return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
}
async function measure(sample: Sample) {
  const { input, sliders } = source(sample)
  if (input.length !== sample.kib * 1024) throw new Error('Wrong sample size')
  const page = document.querySelector('main')!
  let mounts = 0
  let live = 0
  let queries = 0
  let writes = 0
  let release!: () => void
  const Slider = defineComponent({
    props: { value: Number },
    setup(props) {
      onMounted(() => {
        mounts++
        live++
      })
      onUnmounted(() => {
        live--
      })
      return () => h('input', { type: 'range', value: props.value })
    }
  })
  const Probe = defineComponent({
    inheritAttrs: false,
    setup() {
      const ctx = useInstanceContext()
      onMounted(() => {
        mounts++
        live++
        void ctx.call('geocode', { place: 'initial' }, new AbortController()).then(
          () => { writes++ }, () => {})
      })
      onUnmounted(() => {
        live--
      })
      return () => h('span', 'Location')
    }
  })
  const runtime = createIntelligentMD({ components: { Slider, Card: 'div', Map: { ...mapContract, component: Probe } }, services: { geocode: () => new Promise<null>(resolve => {
    queries++
    release = () => resolve(null)
  }) }, timeoutMs: 60000 })
  const session = runtime.open({ format: sample.format, documentId: 'bench' })
  const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
  app.mount(page)
  const batches: { parse: number; render: number; total: number }[] = []
  let cursor = 0
  let first = 0
  let longestFrame = 0
  while (cursor < input.length) {
    const end = Math.min(input.length, cursor + (cursor ? sample.batchKiB * 1024 : 1024))
    const start = performance.now()
    session.append(input.slice(cursor, end))
    if (end === input.length) session.finish()
    else session.flush()
    const parsed = performance.now()
    await nextTick()
    const committed = performance.now()
    batches.push({ parse: parsed - start, render: committed - parsed, total: committed - start })
    // Yield between batches. Include layout and browser scheduling in the frame interval.
    await frame()
    longestFrame = Math.max(longestFrame, performance.now() - start)
    if (!cursor) {
      await frame()
      first = performance.now() - start
      if (!page.querySelector('h2')?.getBoundingClientRect().height) throw new Error('First heading missing')
    }
    if (queries !== 1 || mounts !== live) throw new Error('Unexpected side effect in batch ' + end)
    cursor = end
  }
  const diagnostics = session.getSnapshot().diagnostics.map(d => d.code)
  if (diagnostics.join() !== (sample.kind === 'broken' ? 'UNCLOSED_COMPONENT' : '')) throw new Error(diagnostics.join())
  if (sample.kind === 'broken' && page.querySelectorAll('article > h2').length !== 2) throw new Error('Lost heading')
  if (page.querySelectorAll('input').length !== sliders) throw new Error('Lost controls')
  session.dispose()
  app.unmount()
  const terminal = session.getSnapshot()
  release()
  await new Promise(resolve => setTimeout(resolve, 0))
  const effects = { remounts: mounts - sliders - 1, extraQueries: queries - 1, retained: live + session.instances().length, pending: runtime.activeRequests(), lateWrites: writes + Number(session.getSnapshot() !== terminal) }
  if (Object.values(effects).some(n => n !== 0)) throw new Error(JSON.stringify(effects))
  return { first, longestFrame, sliders, batches, effects }
}
window.measure = measure
