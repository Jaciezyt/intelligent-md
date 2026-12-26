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
const { rekaSlider } = await import('../../packages/components/src/reka.ts')
const { createIntelligentMD } = await import('../../packages/runtime/src/index.ts')

function open(runtime: Runtime, source: string, format: 'mdx' | 'mdc' = 'mdx') {
  const session = runtime.open({ documentId: 'trip', format, initialState: { zoom: 8 } })
  session.append(source)
  session.finish()
  return session
}

function mount(t: TestContext, session: Session) {
  const current = shallowRef(session)
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({ render: () => h(IntelligentMarkdown, { session: current.value }) })
  const unmount = () => {
    if (root.isConnected) app.unmount()
    root.remove()
  }
  t.after(() => { unmount(); session.dispose() })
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
  return { registration: { ...rekaSlider, component }, listeners, slotsSeen, disposed }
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

test('Reka conversion, atomic replacement, stale callbacks and host-owned sessions', async t => {
  const p = probe(), replacement = probe()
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
      components: { Slider: { ...rekaSlider, component, encode: { value(n: number) {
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

type Recovery = { id: string; mdx: string; mdc: string; expect: {
  textInOrder: string[]; topLevelHeading: string; diagnostic: string | null
  mounts: { Card?: number; Map?: number }; zoom?: number; disabledLabel?: string; codeContains?: string
} }
const cases: Recovery[] = JSON.parse(readFileSync(new URL('../../docs/plan/examples/recovery.json', import.meta.url), 'utf8'))
for (const row of cases.filter(c => c.id !== 'split-place')) {
  for (const format of ['mdx', 'mdc'] as const) {
    test(`${format} recovery: ${row.id}`, async t => {
      const cardMounted = t.mock.fn(), mapMounted = t.mock.fn()
      const Map: Registration = {
        contract: { content: 'none', props: { place: { type: 'string' }, zoom: { type: 'number', default: 8 } },
          events: { change: { type: 'number' } }, model: { prop: 'zoom', event: 'change' } },
        actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } },
        component: defineComponent({ emits: ['change'], setup(_, { attrs, emit }) {
          onMounted(mapMounted)
          return () => h('button', { class: 'map', onClick: () => emit('change', 13) }, String(attrs.zoom))
        } })
      }
      const runtime = createIntelligentMD({ components: { Map, Button, Card: wrapper('section', cardMounted) } })
      const session = open(runtime, row[format], format)
      const { root } = mount(t, session)
      const expected = row.expect
      let offset = 0
      for (const text of expected.textInOrder) {
        const index = root.textContent.indexOf(text, offset)
        assert.ok(index >= offset, text)
        offset = index + text.length
      }
      assert.deepEqual([...root.querySelectorAll('article > h2')].map(h => h.textContent), [expected.topLevelHeading])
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
