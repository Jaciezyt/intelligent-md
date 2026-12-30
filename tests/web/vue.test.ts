import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import type { Runtime, Session, Registration } from '@intelligent-md/runtime'

const { window } = new JSDOM('<!doctype html><body></body>')
const { document, Element, HTMLElement, SVGElement, Node, Event } = window
Object.assign(globalThis, { window, document, Element, HTMLElement, SVGElement, Node, Event })
after(() => window.close())

// runtime-dom captures document at import time.
const { createApp, defineComponent, h, nextTick, onMounted, shallowRef } = await import('vue')
const { IntelligentMarkdown, useInstanceContext } = await import('../../packages/vue/src/index.ts')
const { createIntelligentMD } = await import('../../packages/runtime/src/index.ts')

const arraySlider = {
  component: null,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change(xs: unknown): number {
      if (!Array.isArray(xs) || xs.length !== 1 || !Number.isFinite(xs[0])) {
        throw new TypeError('Expected one finite number')
      }
      return xs[0]
    }
  }
} satisfies Registration

function open(runtime: Runtime, source: string, format: 'mdx' | 'mdc' = 'mdx') {
  const session = runtime.open({ documentId: 'trip', format, initialState: { zoom: 8 } })
  session.append(source)
  session.finish()
  return session
}

function mount(t: TestContext, session: Session, slots?: Record<string, (props: Record<string, unknown>) => unknown>) {
  const current = shallowRef(session)
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({ render: () => h(IntelligentMarkdown, { session: current.value }, slots) })
  const unmount = () => {
    if (root.isConnected) app.unmount()
    root.remove()
  }
  t.after(() => {
    unmount()
    session.dispose()
  })
  app.mount(root)
  return { root, current, unmount }
}

function wrapper(tag: string, mounted = () => {}) {
  return defineComponent({ setup(_, { slots }) {
    onMounted(mounted)
    return () => h(tag, slots.default?.())
  } })
}
const Button = wrapper('button')
const slider = '<Slider id="level" bind="zoom" />'

function probe() {
  const listeners: ((payload: unknown) => void)[] = []
  const slotsSeen: string[][] = []
  const disposed: number[] = []
  const component = defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      // Capture the actual listener rather than Vue emit, which ignores unmounted instances.
      const index = listeners.push(attrs['onUpdate:modelValue'] as (payload: unknown) => void)
      slotsSeen.push(Object.keys(slots))
      useInstanceContext().onDispose(() => disposed.push(index))
      return () => h('output', attrs, JSON.stringify(attrs.modelValue))
    }
  })
  return { registration: { ...arraySlider, component }, listeners, slotsSeen, disposed }
}

test('blocks share state; inline and none slots enforce content and attribute boundaries', async t => {
  const p = probe()
  const runtime = createIntelligentMD({ components: { Card: wrapper('section'), Button, Slider: p.registration } })
  const session = open(runtime, [
    '<Card id="trip">', '上午', slider, '<Slider bind="zoom" />',
    '<Button>\n**查看** *详情*\n</Button>', '<Button>\n[链接](https://example.org)\n</Button>',
    '<Button>\n<Button>\n内层\n</Button>\n</Button>',
    '<Button action="bad" args={{"place":12}}>\n错误\n</Button>', '</Card>',
    '[安全](https://example.org) [危险](javascript:alert)', '<img src="x" onerror="alert()">'
  ].join('\n\n'))
  const { root } = mount(t, session)
  const card = root.querySelector('section')!
  assert.equal(card.querySelector('p')?.textContent, '上午')
  assert.deepEqual(p.slotsSeen, [[], []])
  p.listeners[0]([12])
  await nextTick()
  assert.deepEqual([...card.querySelectorAll('output')].map(el => el.textContent), ['[12]', '[12]'])
  const buttons = [...card.querySelectorAll('button')]
  assert.equal(buttons.length, 4)
  assert.equal(buttons[0].querySelector('strong')?.textContent, '查看')
  assert.equal(buttons[0].querySelector('em')?.textContent, '详情')
  assert.equal(buttons[0].disabled, false)
  assert.deepEqual(buttons.slice(1).map(b => b.textContent), ['链接', '内层', '错误'])
  assert.equal(buttons[3].disabled, true)
  assert.equal(root.querySelector('button p, button a, button button, [id], [bind], [action], [args], img, [onerror]'), null)
  assert.deepEqual([...root.querySelectorAll('a')].map(a => a.href), ['https://example.org/'])
  assert.ok(session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_CONTENT'))
})

test('#math slot wraps inline and block math without touching control labels and caches KaTeX sync render', async t => {
  const runtime = createIntelligentMD({ components: { Button } })
  const seen: Array<{ tex: string; display: boolean }> = []
  const session = open(runtime, '当 $a>0$ 时\n\n$$\ny=ax^2\n$$\n\n<Button>\n公式 $x$\n</Button>')
  const { root } = mount(t, session, {
    math: ({ tex, display, node }) => {
      seen.push({ tex: tex as string, display: display as boolean })
      return h('span', { class: 'math-wrap', 'data-display': String(display) }, [node as never])
    }
  })
  assert.deepEqual(seen, [{ tex: 'a>0', display: false }, { tex: 'y=ax^2', display: true }])
  assert.equal(root.querySelectorAll('.math-wrap[data-display="false"] .imd-inline-math').length, 1)
  assert.equal(root.querySelectorAll('.math-wrap[data-display="true"] .imd-equation').length, 1)
  assert.equal(root.querySelector('button .math-wrap'), null)
  assert.ok(root.querySelector('button .imd-inline-math'))

  for (let i = 0; i < 40 && !root.querySelector('.katex'); i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.ok(root.querySelector('.katex'))
  const second = open(runtime, '同步 $b<0$')
  const { root: secondRoot } = mount(t, second)
  await nextTick()
  assert.ok(secondRoot.querySelector('.imd-inline-math .katex'))
})

for (const format of ['mdx', 'mdc'] as const) {
  test(format + ' layout: nested Grid in a host Card keeps its children interactive', async t => {
    const p = probe()
    const runtime = createIntelligentMD({ components: { Card: wrapper('section'), Slider: p.registration } })
    const lines = format === 'mdx'
      ? ['<Card>', '<Grid columns={2} gap="sm">', '缩放', slider, '</Grid>', '</Card>']
      : ['::card', ':::grid{:columns="2" gap="sm"}', '缩放', '::::slider{id="level" bind="zoom"}', '::::', ':::', '::']
    const session = open(runtime, lines.join('\n'), format)
    const { root } = mount(t, session)
    const grid = root.querySelector<HTMLElement>('section > [data-imd-component="Grid"]')!
    assert.equal(grid.style.display, 'grid')
    assert.equal(grid.style.gap, '0.5rem')
    assert.equal(grid.firstElementChild?.textContent, '缩放')
    p.listeners[0]([12])
    await nextTick()
    assert.equal(grid.querySelector('output')?.textContent, '[12]')
    assert.equal(session.getSnapshot().state.zoom, 12)
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  })
}

test('layout override: missing or failed views retain child order and working controls', async t => {
  for (const Grid of [null, defineComponent({ render() {
    throw new Error('failed layout')
  } })]) {
    const p = probe()
    const runtime = createIntelligentMD({ components: { Grid, Slider: p.registration } })
    const session = open(runtime, ['<Grid columns={2}>', '前文', slider, '后文', '</Grid>'].join('\n'))
    const { root } = mount(t, session)
    await nextTick()
    assert.match(root.textContent ?? '', /前文\[8\]后文/)
    assert.equal(p.listeners.length, 1)
    p.listeners[0]([12])
    await nextTick()
    assert.equal(root.querySelector('output')?.textContent, '[12]')
    assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), [Grid ? 'RENDER_FAILED' : 'UNAVAILABLE_COMPONENT'])
  }
})

test('array slider conversion, atomic replacement, stale callbacks and host-owned sessions', async t => {
  const p = probe()
  const replacement = probe()
  const mounted = t.mock.fn()
  const Card = wrapper('section', mounted)
  const runtime = createIntelligentMD({ components: { Card, Slider: p.registration } })
  const source = slider + '\n\n<Card>\n邻居\n</Card>'
  const first = open(runtime, source)
  const { root, current, unmount } = mount(t, first)
  const neighbor = root.querySelector('section')!
  assert.equal(root.querySelector('output')?.textContent, '[8]')
  const send = p.listeners[0]
  for (const payload of [[], [1, 2], [NaN], [101]]) {
    send(payload)
    await nextTick()
    assert.equal(first.getSnapshot().state.zoom, 8)
    const code = payload[0] === 101 ? 'INVALID_EVENT' : 'INVALID_CONVERSION'
    assert.ok(first.getSnapshot().diagnostics.some(d => d.code === code))
  }
  const before = first.getSnapshot()
  assert.throws(() => runtime.replaceComponents({ Card, Slider: { ...p.registration, events: { typo: 'update:modelValue' } } }))
  assert.equal(first.getSnapshot(), before)
  send([13])
  await nextTick()
  assert.deepEqual(first.getSnapshot().diagnostics, [])
  assert.equal(first.getSnapshot().state.zoom, 13)
  assert.equal(p.listeners.length, 1)
  runtime.replaceComponents({ Card, Slider: replacement.registration })
  send([21])
  await nextTick()
  assert.deepEqual(p.disposed, [1])
  assert.equal(root.querySelector('output')?.textContent, '[13]')
  assert.equal(root.querySelector('section'), neighbor)
  assert.equal(mounted.mock.callCount(), 1)
  const second = open(runtime, source)
  t.after(() => second.dispose())
  current.value = second
  await nextTick()
  replacement.listeners[0]([22])
  assert.deepEqual(replacement.disposed, [1])
  assert.equal(first.getSnapshot().state.zoom, 13)
  assert.equal(second.getSnapshot().state.zoom, 8)
  replacement.listeners[1]([15])
  assert.equal(second.getSnapshot().state.zoom, 15)
  unmount()
  replacement.listeners[1]([23])
  assert.deepEqual(replacement.disposed, [1, 2])
  assert.equal(second.getSnapshot().state.zoom, 15)
  for (const session of [first, second]) {
    session.setState('zoom', 16)
    assert.equal(session.getSnapshot().state.zoom, 16)
  }
})

for (const code of ['INVALID_CONVERSION', 'RENDER_FAILED']) {
  test(`${code}: retry resolves only the failed control`, async t => {
    let broken = true
    const events: string[] = []
    const component = defineComponent({ setup(_, { attrs }) {
      onMounted(() => {
        if (broken && attrs.label === '故障' && code === 'RENDER_FAILED') throw Error('mount')
      })
      return () => h('input', { value: String(attrs.modelValue) })
    } })
    const runtime = createIntelligentMD({
      components: { Slider: { ...arraySlider, component, encode: { value(n: number) {
        if (broken && n === 5 && code === 'INVALID_CONVERSION') throw Error('encode')
        return [n]
      } } } },
      onDiagnostic: e => events.push(`${e.kind}:${e.diagnostic.code}`)
    })
    const session = open(runtime, '<Slider label="故障" value={5} />\n\n' + slider)
    const { root } = mount(t, session)
    await nextTick()
    assert.deepEqual(events, [`added:${code}`])
    assert.equal(root.querySelectorAll('input').length, 1)
    const peer = root.querySelector('input')!
    peer.focus()
    session.setState('zoom', 14)
    await nextTick()
    assert.equal(peer.value, '14')
    broken = false
    root.querySelector('button')!.click()
    await nextTick()
    assert.equal(root.querySelector('[role=status]'), null)
    assert.deepEqual([...root.querySelectorAll('input')].map(el => el.value), ['5', '14'])
    assert.equal(document.activeElement, peer)
    assert.deepEqual(events, [`added:${code}`, `resolved:${code}`])
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  })
}

const read = (file: string) => readFileSync(new URL('../../docs/examples/' + file, import.meta.url), 'utf8')
type Recovery = { id: string; mdx: string | string[]; mdc: string | string[]; expect: {
  textInOrder?: string[];
  topLevelHeading?: string;
  diagnostic: string | null;
  serviceCalls: number
  mounts: { Card?: number; Map?: number };
  zoom?: number;
  disabledLabel?: string;
  codeContains?: string
} }
const cases: Recovery[] = JSON.parse(read('recovery.json'))

function stream(t: TestContext, format: 'mdx' | 'mdc') {
  const cardMounted = t.mock.fn()
  const mapMounted = t.mock.fn()
  const lookup = t.mock.fn()
  const Map: Registration = {
    contract: { content: 'none', props: { place: { type: 'string' }, zoom: { type: 'number', default: 8 } }, events: { change: { type: 'number' } }, model: { prop: 'zoom', event: 'change' } },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } },
    component: defineComponent({ emits: ['change'], setup(_, { attrs, emit }) {
      onMounted(() => {
        mapMounted(attrs.zoom)
        if (attrs.place) lookup(attrs.place)
      })
      return () => h('button', { class: 'map', onClick: () => emit('change', 13) }, String(attrs.zoom))
    } })
  }
  const runtime = createIntelligentMD({ components: { Map, Button, Slider: wrapper('output'), Card: { component: wrapper('section', cardMounted), preview: false } } })
  const session = runtime.open({ documentId: 'stream', format, initialState: { zoom: 8 } })
  const view = mount(t, session)
  async function push(chunk: string) {
    session.append(chunk)
    session.flush()
    await nextTick()
  }
  return { ...view, session, push, cardMounted, mapMounted, lookup }
}

test('microtask batching, manual flush, local model, terminal calls and cancellation', async () => {
  const runtime = createIntelligentMD({ components: { Slider: {} } })
  const open = () => runtime.open({ documentId: 'same', format: 'mdx' })
  const s = open()
  const versions: number[] = []
  s.subscribe(frame => versions.push(frame.inputVersion))
  s.append('<Sli')
  s.append('der />\n')
  assert.deepEqual(versions, [])
  await Promise.resolve()
  assert.deepEqual(versions, [1])
  const info = () => s.getSnapshot().nodes['root.children[0]']
  const ctx = s.connect(info().key, info().version)
  assert.ok(ctx.emit('change', 7))
  s.append('新正文')
  s.flush()
  assert.equal(info().props.value, 7)
  assert.ok(ctx.emit('change', 12))
  s.append('。')
  s.finish()
  assert.equal(s.append('late'), 'SESSION_FINISHED')
  assert.equal(info().props.value, 12)
  await Promise.resolve()
  assert.deepEqual(versions, [1, 1, 2, 2, 3])
  s.dispose()
  const other = open()
  other.append('<Slider />')
  other.dispose()
  await Promise.resolve()
  assert.equal(other.append('late'), 'SESSION_DISPOSED')
  assert.equal(other.getSnapshot().inputVersion, 0)
  assert.equal(ctx.emit('change', 1), false)
})

function* partitions(source: string) {
  yield [source]
  for (let i = 0; i <= source.length; i++) yield [source.slice(0, i), source.slice(i)]
  yield source.split('')
  let seed = 42
  const chunks = []
  for (let i = 0; i < source.length;) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const size = 1 + seed % 11
    chunks.push(source.slice(i, i + size))
    i += size
  }
  yield chunks
  const decoder = new TextDecoder()
  yield [...new TextEncoder().encode(source)].map(b => decoder.decode(Uint8Array.of(b), { stream: true })).concat(decoder.decode())
}

for (const format of ['mdx', 'mdc'] as const) {
  const mdx = format === 'mdx'
  test(format + ' S01: all boundaries, characters, seeded and decoded bytes', async t => {
    const source = read('hangzhou.' + format)
    const expected = JSON.parse(read('hangzhou.tree.json'))
    const end = source.indexOf(mdx ? '/>' : '\n::\n', source.indexOf('杭州"')) + (mdx ? 2 : 4)
    let batches = 0
    let reused = 0
    let runs = 0
    let elapsed = 0
    for (const chunks of partitions(source)) {
      const { session, push, root, unmount, mapMounted, lookup } = stream(t, format)
      let size = 0
      const check = async (chunk?: string) => {
        const before = session.getSnapshot()
        const start = performance.now()
        if (chunk === undefined) {
          session.finish()
          await nextTick()
        } else {
          size += chunk.length
          await push(chunk)
        }
        elapsed += performance.now() - start
        const frame = session.getSnapshot()
        batches += frame.inputVersion - before.inputVersion
        for (const [path, info] of Object.entries(before.nodes)) {
          assert.equal(frame.nodes[path], info)
          reused++
        }
        assert.deepEqual(frame.diagnostics, [])
        assert.equal(frame.state.zoom, 8)
        assert.equal(mapMounted.mock.callCount(), Number(size >= end))
        assert.equal(lookup.mock.callCount(), Number(size >= end))
      }
      for (const chunk of chunks) await check(chunk)
      await check()
      await check()
      assert.deepEqual(session.getSnapshot().tree, expected)
      assert.deepEqual(lookup.mock.calls[0].arguments, ['杭州'])
      assert.equal(root.querySelector('h2')?.textContent, '杭州一日游')
      assert.equal(root.querySelector('output')?.textContent, '8')
      assert.equal(root.querySelector('.map')?.textContent, '8')
      assert.equal(root.querySelector('button:disabled')?.textContent, '查看西湖')
      unmount()
      session.dispose()
      runs++
    }
    t.diagnostic(JSON.stringify({ runs, batches, reused, parseAndRenderMs: Math.round(elapsed) }))
  })

  const map = mdx ? '<Map place="杭州" />' : '::map{place="杭州"}\n::'
  const json = mdx ? '<Map place={"杭州"} />' : '::map{:place=\'"杭州"\'}\n::'
  test(format + ' tag, quote, JSON: resume once or finish as text', async t => {
    for (const [full, cut] of [[map, 3], [map, map.indexOf('州')], [json, json.indexOf('州')]] as const) {
      for (const resume of [false, true]) {
        const { session, push, root, mapMounted, lookup } = stream(t, format)
        await push(full.slice(0, cut))
        assert.equal(session.getSnapshot().pending.length, 1)
        assert.deepEqual(session.getSnapshot().diagnostics, [])
        assert.equal(mapMounted.mock.callCount(), 0)
        assert.equal(lookup.mock.callCount(), 0)
        if (resume) {
          await push(full.slice(cut))
          assert.equal(mapMounted.mock.callCount(), Number(mdx))
          await push('\r\n')
          assert.equal(mapMounted.mock.callCount(), 1)
        }
        session.finish()
        session.finish()
        await nextTick()
        if (!resume) assert.equal(root.textContent, full.slice(0, cut))
        assert.equal(mapMounted.mock.callCount(), Number(resume))
        assert.equal(lookup.mock.callCount(), Number(resume))
      }
    }
  })
  test(format + ' interrupted action object and trailing escape remain inert', async t => {
    const source = read('hangzhou.' + format)
    const cut = source.indexOf('西湖') + 1
    for (const suffix of ['', '\\', source.slice(cut)]) {
      const { session, root, push, lookup, mapMounted } = stream(t, format)
      await push(source.slice(0, cut))
      assert.equal(session.getSnapshot().pending.length, 1)
      assert.equal(root.querySelector('button:disabled'), null)
      await push(suffix)
      session.finish()
      await nextTick()
      if (suffix.length > 1) assert.deepEqual(session.getSnapshot().tree, JSON.parse(read('hangzhou.tree.json')))
      else {
        assert.equal(root.querySelector('button:disabled'), null)
        assert.ok(root.textContent.endsWith('西' + suffix))
        assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), ['UNCLOSED_COMPONENT'])
      }
      assert.equal(mapMounted.mock.callCount(), 1)
      assert.equal(lookup.mock.callCount(), 1)
    }
  })
  test(format + ' pending layouts reveal text but never mount a map until all parents close', async t => {
    for (const complete of [true, false]) {
      const { session, push, root, mapMounted, lookup } = stream(t, format)
      await push(mdx ? '<Stack>\n<Box>\n已到达\n<Map place="杭州" />\n</Box>\n'
        : '::stack\n:::box\n已到达\n::::map{place="杭州"}\n::::\n:::\n')
      const text = root.querySelector('[data-imd-component=Box] p')
      assert.equal(text?.textContent, '已到达')
      assert.equal(mapMounted.mock.callCount(), 0)
      assert.equal(lookup.mock.callCount(), 0)
      assert.equal(session.getSnapshot().pending.length, 1)
      if (complete) await push(mdx ? '</Stack>\n' : '::\n')
      session.finish()
      session.finish()
      await nextTick()
      assert.equal(root.querySelector('[data-imd-component=Box] p'), text)
      assert.equal(mapMounted.mock.callCount(), Number(complete))
      assert.equal(lookup.mock.callCount(), Number(complete))
      assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), complete ? [] : ['UNCLOSED_COMPONENT'])
    }
  })
  test(format + ' pending parent, ID conflict and repeated finish preserve first map', async t => {
    const { session, push, root, mapMounted, lookup } = stream(t, format)
    const nested = mdx ? '<Card>\n<Map id="first" place="杭州" bind="zoom" />' :
      '::card\n:::map{id="first" place="杭州" bind="zoom"}\n:::'
    await push(nested + '\n')
    assert.equal(mapMounted.mock.callCount(), 0)
    assert.equal(lookup.mock.callCount(), 0)
    session.setState('zoom', 12)
    await push(mdx ? '</Card>\n' : '::\n')
    const button = root.querySelector<HTMLButtonElement>('.map')!
    assert.deepEqual(mapMounted.mock.calls[0].arguments, [12])
    button.focus()
    button.click()
    await push(mdx ? '<Map id="first" place="重复" />' : '::map{id="first" place="重复"}\n::\n')
    session.finish()
    session.finish()
    await nextTick()
    assert.equal(document.activeElement, button)
    assert.equal(button.textContent, '13')
    assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), ['DUPLICATE_ID'])
    assert.equal(mapMounted.mock.callCount(), 1)
    assert.equal(lookup.mock.callCount(), 1)
  })
  test(format + ' protected or misclosed fragments never query', async t => {
    for (const source of ['~~~\n' + map, '\\' + map, '`code\n' + map + '\n`',
      (mdx ? '<Card>\n</Other>' : '::card\n:::') + '\n' + map + '\n\n## 后文']) {
      const { session, push, mapMounted, lookup, root } = stream(t, format)
      for (const ch of source) await push(ch)
      session.finish()
      await nextTick()
      assert.equal(mapMounted.mock.callCount(), 0)
      assert.equal(lookup.mock.callCount(), 0)
      assert.ok(root.textContent.includes('杭州'))
    }
  })
  for (const row of cases) {
    test(format + ' recovery: ' + row.id, async t => {
      const { session, push, root, cardMounted, mapMounted, lookup } = stream(t, format)
      const input = row[format]
      if (Array.isArray(input)) {
        await push(input[0])
        assert.deepEqual(session.getSnapshot().diagnostics, [])
        assert.equal(mapMounted.mock.callCount(), 0)
        assert.equal(lookup.mock.callCount(), 0)
        await push(input[1])
      } else for (const ch of input) await push(ch)
      session.finish()
      await nextTick()
      const expected = row.expect
      assert.equal(lookup.mock.callCount(), expected.serviceCalls)
      let offset = 0
      for (const text of expected.textInOrder ?? []) {
        const index = root.textContent.indexOf(text, offset)
        assert.ok(index >= offset, text)
        offset = index + text.length
      }
      assert.deepEqual([...root.querySelectorAll('article > h2')].map(h => h.textContent), expected.topLevelHeading ? [expected.topLevelHeading] : [])
      assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), expected.diagnostic ? [expected.diagnostic] : [])
      if (expected.codeContains) assert.ok(root.querySelector('pre code')?.textContent?.includes(expected.codeContains))
      if (expected.disabledLabel) assert.equal(root.querySelector('button:disabled')?.textContent, expected.disabledLabel)
      if (expected.zoom) {
        const button = root.querySelector<HTMLButtonElement>('button.map')!
        button.focus()
        button.click()
        await nextTick()
        assert.equal(session.getSnapshot().state.zoom, expected.zoom)
        assert.equal(button.textContent, String(expected.zoom))
        assert.equal(document.activeElement, button)
      }
      assert.equal(cardMounted.mock.callCount(), expected.mounts.Card ?? 0)
      assert.equal(mapMounted.mock.callCount(), expected.mounts.Map ?? 0)
    })
  }
}
