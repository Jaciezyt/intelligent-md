import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import type { ReactNode } from 'react'
import type { Registration, Runtime, Session } from '@intelligent-md/runtime'
import type { RenderMath, RendererMessages } from '@intelligent-md/react'

const { window } = new JSDOM('<!doctype html><body></body>')
const { document, Element, HTMLElement, SVGElement, Node, Event } = window
Object.assign(globalThis, {
  window,
  document,
  Element,
  HTMLElement,
  SVGElement,
  Node,
  Event,
  IS_REACT_ACT_ENVIRONMENT: true
})
after(() => window.close())

const { act, createElement: h, StrictMode, useEffect } = await import('react')
const { createRoot } = await import('react-dom/client')
const { IntelligentMarkdown, mathText, useInstanceContext } = await import('@intelligent-md/react')
const { createIntelligentMD } = await import('../../packages/runtime/src/index.ts')

const sliderAdapter = {
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change(raw: unknown) {
      if (!Array.isArray(raw) || raw.length !== 1 || typeof raw[0] !== 'number' || !Number.isFinite(raw[0])) {
        throw new TypeError('invalid slider value')
      }
      return raw[0]
    }
  }
}

function open(runtime: Runtime, source: string, format: 'mdx' | 'mdc' = 'mdx') {
  const session = runtime.open({ documentId: 'trip', format, initialState: { zoom: 8 } })
  session.append(source)
  session.finish()
  return session
}

type MountOptions = {
  strict?: boolean
  messages?: RendererMessages
  renderText?: (value: string) => ReactNode
  renderMath?: RenderMath
}

function mount(t: TestContext, session: Session, options: MountOptions = {}) {
  const rootEl = document.body.appendChild(document.createElement('div'))
  const reactRoot = createRoot(rootEl, { onCaughtError: () => {} })
  let currentSession = session
  let currentOptions = options
  const render = (nextSession = currentSession, nextOptions = currentOptions) => {
    currentSession = nextSession
    currentOptions = nextOptions
    const tree = h(IntelligentMarkdown, {
      session: currentSession,
      messages: currentOptions.messages,
      renderText: currentOptions.renderText,
      renderMath: currentOptions.renderMath
    })
    act(() => {
      reactRoot.render(currentOptions.strict ? h(StrictMode, null, tree) : tree)
    })
  }
  const unmount = () => {
    if (rootEl.isConnected) {
      act(() => {
        reactRoot.unmount()
      })
      rootEl.remove()
    }
  }
  t.after(() => {
    unmount()
    session.dispose()
  })
  render()
  return { root: rootEl, render, unmount }
}

function wrapper(tag: string, mounted?: () => void) {
  return function Wrapped({ children, disabled }: { children?: ReactNode; disabled?: boolean }) {
    useEffect(() => {
      mounted?.()
    }, [])
    return h(tag, disabled ? { disabled: true } : null, children)
  }
}

const Button = wrapper('button')
const slider = '<Slider id="level" bind="zoom" />'

function probe() {
  const listeners: Array<(payload: unknown) => void> = []
  const childrenSeen: unknown[] = []
  const disposed: number[] = []
  function ProbeSlider(props: Record<string, unknown>) {
    const ctx = useInstanceContext()
    const captured = props['onUpdate:modelValue'] as (payload: unknown) => void
    const children = props.children
    useEffect(() => {
      const index = listeners.push(captured)
      childrenSeen.push(children)
      ctx.onDispose(() => disposed.push(index))
    }, [ctx, captured])
    return h('output', { 'data-label': props.label as string | undefined }, JSON.stringify(props.modelValue))
  }
  return { registration: { ...sliderAdapter, component: ProbeSlider }, listeners, childrenSeen, disposed }
}

test('blocks share state; inline and none slots enforce content and attribute boundaries', t => {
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
  assert.deepEqual(p.childrenSeen, [undefined, undefined])
  act(() => {
    p.listeners[0]([12])
  })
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

for (const format of ['mdx', 'mdc'] as const) {
  test(format + ' layout: nested Grid in a host Card keeps its children interactive', t => {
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
    act(() => {
      p.listeners[0]([12])
    })
    assert.equal(grid.querySelector('output')?.textContent, '[12]')
    assert.equal(session.getSnapshot().state.zoom, 12)
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  })
}

test('layout override: missing or failed views retain child order and working controls', t => {
  function BrokenGrid(): ReactNode {
    throw new Error('failed layout')
  }
  for (const Grid of [null, BrokenGrid]) {
    const p = probe()
    const runtime = createIntelligentMD({ components: { Grid, Slider: p.registration } })
    const session = open(runtime, ['<Grid columns={2}>', '前文', slider, '后文', '</Grid>'].join('\n'))
    const { root } = mount(t, session)
    assert.match(root.textContent ?? '', /前文\[8\]后文/)
    assert.equal(p.listeners.length, 1)
    act(() => {
      p.listeners[0]([12])
    })
    assert.equal(root.querySelector('output')?.textContent, '[12]')
    assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), [Grid ? 'RENDER_FAILED' : 'UNAVAILABLE_COMPONENT'])
  }
})

test('conversion, atomic replacement, stale callbacks, focus preservation and host-owned sessions', t => {
  const p = probe()
  const replacement = probe()
  const mounted = t.mock.fn()
  const Card = wrapper('section', mounted)
  const runtime = createIntelligentMD({ components: { Card, Slider: p.registration } })
  const source = slider + '\n\n<Card>\n邻居\n</Card>'
  const first = open(runtime, source)
  const { root, render, unmount } = mount(t, first)
  const neighbor = root.querySelector('section')!
  assert.equal(root.querySelector('output')?.textContent, '[8]')
  const send = p.listeners[0]
  for (const payload of [[], [1, 2], [NaN], [101]]) {
    act(() => {
      send(payload)
    })
    assert.equal(first.getSnapshot().state.zoom, 8)
    const code = payload[0] === 101 ? 'INVALID_EVENT' : 'INVALID_CONVERSION'
    assert.ok(first.getSnapshot().diagnostics.some(d => d.code === code))
  }
  const before = first.getSnapshot()
  assert.throws(() => runtime.replaceComponents({ Card, Slider: { ...p.registration, events: { typo: 'update:modelValue' } } }))
  assert.equal(first.getSnapshot(), before)
  act(() => {
    send([13])
  })
  assert.deepEqual(first.getSnapshot().diagnostics, [])
  assert.equal(first.getSnapshot().state.zoom, 13)
  assert.equal(p.listeners.length, 1)
  act(() => {
    runtime.replaceComponents({ Card, Slider: replacement.registration })
    send([21])
  })
  assert.deepEqual(p.disposed, [1])
  assert.equal(root.querySelector('output')?.textContent, '[13]')
  assert.equal(root.querySelector('section'), neighbor)
  assert.equal(mounted.mock.callCount(), 1)
  const second = open(runtime, source)
  t.after(() => second.dispose())
  render(second)
  act(() => {
    replacement.listeners[0]([22])
  })
  assert.deepEqual(replacement.disposed, [1])
  assert.equal(first.getSnapshot().state.zoom, 13)
  assert.equal(second.getSnapshot().state.zoom, 8)
  act(() => {
    replacement.listeners[1]([15])
  })
  assert.equal(second.getSnapshot().state.zoom, 15)
  unmount()
  act(() => {
    replacement.listeners[1]([23])
  })
  assert.deepEqual(replacement.disposed, [1, 2])
  assert.equal(second.getSnapshot().state.zoom, 15)
  for (const session of [first, second]) {
    session.setState('zoom', 16)
    assert.equal(session.getSnapshot().state.zoom, 16)
  }
})

test('focus restores to the replacement control after hot swap', t => {
  function SliderA({ value, onValueChange }: { value: number; onValueChange: (n: number) => void }) {
    return h('input', { 'data-lib': 'a', value: String(value), onChange: e => onValueChange(Number(e.target.value)) })
  }
  function SliderB({ value, onChange }: { value: number; onChange: (n: number) => void }) {
    return h('input', { 'data-lib': 'b', value: String(value), onChange: e => onChange(Number(e.target.value)) })
  }
  const runtime = createIntelligentMD({
    components: { Slider: { component: SliderA, events: { change: 'onValueChange' } } }
  })
  const session = open(runtime, slider)
  const { root } = mount(t, session)
  const firstInput = root.querySelector<HTMLInputElement>('input[data-lib="a"]')!
  firstInput.focus()
  assert.equal(document.activeElement, firstInput)
  act(() => {
    runtime.replaceComponents({ Slider: { component: SliderB, events: { change: 'onChange' } } })
  })
  const nextInput = root.querySelector<HTMLInputElement>('input[data-lib="b"]')!
  assert.equal(document.activeElement, nextInput)
  assert.equal(nextInput.value, '8')
})

for (const code of ['INVALID_CONVERSION', 'RENDER_FAILED'] as const) {
  test(`${code}: retry resolves only the failed control`, t => {
    let broken = true
    const events: string[] = []
    function TestSlider({ label, modelValue }: { label?: string; modelValue: number[] }) {
      useEffect(() => {
        if (broken && label === '故障' && code === 'RENDER_FAILED') throw new Error('mount')
      }, [label])
      return h('input', { value: String(modelValue), readOnly: true })
    }
    const runtime = createIntelligentMD({
      components: {
        Slider: {
          ...sliderAdapter,
          component: TestSlider,
          encode: {
            value(n: number) {
              if (broken && n === 5 && code === 'INVALID_CONVERSION') throw new Error('encode')
              return [n]
            }
          }
        }
      },
      onDiagnostic: e => events.push(`${e.kind}:${e.diagnostic.code}`)
    })
    const session = open(runtime, '<Slider label="故障" value={5} />\n\n' + slider)
    const { root } = mount(t, session)
    assert.deepEqual(events, [`added:${code}`])
    assert.equal(root.querySelectorAll('input').length, 1)
    const peer = root.querySelector('input')!
    peer.focus()
    act(() => {
      session.setState('zoom', 14)
    })
    assert.equal(peer.value, '14')
    broken = false
    act(() => {
      root.querySelector('button')!.click()
    })
    assert.equal(root.querySelector('[role=status]'), null)
    assert.deepEqual([...root.querySelectorAll('input')].map(el => el.value), ['5', '14'])
    assert.equal(document.activeElement, peer)
    assert.deepEqual(events, [`added:${code}`, `resolved:${code}`])
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  })
}

test('React StrictMode handles connect, actions, services and disposal cleanly', async t => {
  const handled: string[] = []
  let geocodeCalls = 0
  const Target: Registration = {
    contract: { content: 'none', props: { place: { type: 'string' } } },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } },
    services: ['geocode'],
    component: function TargetView({ place }: { place?: string }) {
      const ctx = useInstanceContext()
      useEffect(() => {
        const stop = ctx.handle('flyTo', async input => {
          const target = (input as { place: string }).place
          await ctx.call('geocode', { place: target }, { signal: new AbortController().signal })
          handled.push(target)
        })
        return stop
      }, [ctx])
      return h('div', { className: 'target' }, place)
    }
  }
  const runtime = createIntelligentMD({
    components: {
      Target,
      Button: { component: 'button', events: { press: 'onClick' } }
    },
    services: {
      geocode: () => {
        geocodeCalls++
        return { lat: 30, lng: 120 }
      }
    }
  })
  const session = open(runtime, '<Target id="m" place="杭州" />\n\n<Button action="m.flyTo" args={{"place":"西湖"}}>\n定位\n</Button>')
  const { root, unmount } = mount(t, session, { strict: true })
  const button = root.querySelector<HTMLButtonElement>('button')!
  assert.equal(button.disabled, false)
  assert.equal(session.instances().length, 2)
  await act(async () => {
    button.click()
    await Promise.resolve()
  })
  assert.deepEqual(handled, ['西湖'])
  assert.equal(geocodeCalls, 1)
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  unmount()
  assert.equal(session.instances().length, 0)
})

test('renderText customizes markdown text and code without touching control labels; mathText splits inline TeX', t => {
  const runtime = createIntelligentMD({ components: { Button } })
  const session = open(runtime, '你好 `code`\n\n```\nblock\n```\n\n<Button>\n按钮\n</Button>')
  const { root } = mount(t, session, {
    renderText: value => h('mark', null, value)
  })
  assert.deepEqual([...root.querySelectorAll('mark')].map(el => el.textContent), ['你好 ', 'code', 'block'])
  assert.equal(root.querySelector('button mark'), null)
  assert.equal(root.querySelector('button')?.textContent, '按钮')

  const plain = mathText('no math here')
  assert.equal(plain, 'no math here')
  const mixed = mathText('计算 $x^2$ 与 $y$')
  assert.ok(Array.isArray(mixed) && mixed.length === 4)
})

test('renderMath wraps inline and block math without touching control labels and caches KaTeX sync render', async t => {
  const runtime = createIntelligentMD({ components: { Button } })
  const seen: Array<{ tex: string; display: boolean }> = []
  const session = open(runtime, '当 $a>0$ 时\n\n$$\ny=ax^2\n$$\n\n<Button>\n公式 $x$\n</Button>')
  const { root } = mount(t, session, {
    renderMath: (node, info) => {
      seen.push(info)
      return h('span', { className: 'math-wrap', 'data-display': String(info.display) }, node)
    }
  })
  assert.deepEqual(seen, [{ tex: 'a>0', display: false }, { tex: 'y=ax^2', display: true }])
  assert.equal(root.querySelectorAll('.math-wrap[data-display="false"] .imd-inline-math').length, 1)
  assert.equal(root.querySelectorAll('.math-wrap[data-display="true"] .imd-equation').length, 1)
  assert.equal(root.querySelector('button .math-wrap'), null)
  assert.ok(root.querySelector('button .imd-inline-math'))

  // Wait for KaTeX dynamic import once, then verify subsequent mounts render synchronously.
  for (let i = 0; i < 40 && !root.querySelector('.katex'); i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.ok(root.querySelector('.katex'))
  const second = open(runtime, '同步 $b<0$')
  const { root: secondRoot } = mount(t, second)
  assert.ok(secondRoot.querySelector('.imd-inline-math .katex'))
})

test('IntelligentMarkdown defaults to English fallback messages and reacts to messages overrides', t => {
  function Crash(): ReactNode {
    throw new Error('boom')
  }
  const runtime = createIntelligentMD({
    components: {
      Missing: { contract: { content: 'none', props: {} }, component: null },
      Crash: { contract: { content: 'none', props: {} }, component: Crash }
    }
  })
  const session = open(runtime, '<Missing />\n\n<Crash />')
  const { root, render } = mount(t, session)
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing is unavailable')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'This control is temporarily unavailable.')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')

  render(session, {
    messages: {
      componentUnavailable: name => `${name} unavailable (custom)`,
      controlUnavailable: name => `${name} failed`,
      retry: 'Try again'
    }
  })
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing unavailable (custom)')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'Crash failed')
  assert.equal(root.querySelector('button')?.textContent, 'Try again')

  render(session, {
    messages: {
      componentUnavailable: () => {
        throw new Error('bad')
      },
      controlUnavailable: () => {
        throw new Error('bad')
      }
    }
  })
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing is unavailable')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'This control is temporarily unavailable.')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')
})

const read = (file: string) => readFileSync(new URL('../../docs/examples/' + file, import.meta.url), 'utf8')
type Recovery = {
  id: string
  mdx: string | string[]
  mdc: string | string[]
  expect: {
    textInOrder?: string[]
    topLevelHeading?: string
    diagnostic: string | null
    serviceCalls: number
    mounts: { Card?: number; Map?: number }
    zoom?: number
    disabledLabel?: string
    codeContains?: string
  }
}
const cases: Recovery[] = JSON.parse(read('recovery.json'))

function stream(t: TestContext, format: 'mdx' | 'mdc') {
  const cardMounted = t.mock.fn()
  const mapMounted = t.mock.fn()
  const lookup = t.mock.fn()
  const MapComp: Registration = {
    contract: {
      content: 'none',
      props: { place: { type: 'string' }, zoom: { type: 'number', default: 8 } },
      events: { change: { type: 'number' } },
      model: { prop: 'zoom', event: 'change' }
    },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } },
    component: function FakeMap({ place, zoom, onChange }: { place?: string; zoom: number; onChange: (n: number) => void }) {
      useEffect(() => {
        mapMounted(zoom)
        if (place) lookup(place)
      }, [])
      return h('button', { className: 'map', onClick: () => onChange(13) }, String(zoom))
    }
  }
  const runtime = createIntelligentMD({
    components: {
      Map: MapComp,
      Button,
      Slider: ({ value }: { value?: number }) => h('output', null, value == null ? '' : String(value)),
      Card: { component: wrapper('section', cardMounted), preview: false }
    }
  })
  const session = runtime.open({ documentId: 'stream', format, initialState: { zoom: 8 } })
  const view = mount(t, session)
  function push(chunk: string) {
    act(() => {
      session.append(chunk)
      session.flush()
    })
  }
  function finish() {
    act(() => {
      session.finish()
    })
  }
  return { ...view, session, push, finish, cardMounted, mapMounted, lookup }
}

function* partitions(source: string) {
  yield [source]
  for (let i = 0; i <= source.length; i += 7) yield [source.slice(0, i), source.slice(i)]
  yield source.split('')
  let seed = 42
  const chunks: string[] = []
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
  test(format + ' S01: boundaries, characters, seeded and decoded bytes', t => {
    const source = read('hangzhou.' + format)
    const expected = JSON.parse(read('hangzhou.tree.json'))
    const end = source.indexOf(mdx ? '/>' : '\n::\n', source.indexOf('杭州"')) + (mdx ? 2 : 4)
    for (const chunks of partitions(source)) {
      const { session, push, finish, root, unmount, mapMounted, lookup } = stream(t, format)
      let size = 0
      const check = (chunk?: string) => {
        const before = session.getSnapshot()
        if (chunk === undefined) finish()
        else {
          size += chunk.length
          push(chunk)
        }
        const frame = session.getSnapshot()
        for (const [path, info] of Object.entries(before.nodes)) assert.equal(frame.nodes[path], info)
        assert.deepEqual(frame.diagnostics, [])
        assert.equal(frame.state.zoom, 8)
        assert.equal(mapMounted.mock.callCount(), Number(size >= end))
        assert.equal(lookup.mock.callCount(), Number(size >= end))
      }
      for (const chunk of chunks) check(chunk)
      check()
      check()
      assert.deepEqual(session.getSnapshot().tree, expected)
      assert.deepEqual(lookup.mock.calls[0].arguments, ['杭州'])
      assert.equal(root.querySelector('h2')?.textContent, '杭州一日游')
      assert.equal(root.querySelector('output')?.textContent, '8')
      assert.equal(root.querySelector('.map')?.textContent, '8')
      assert.equal(root.querySelector('button:disabled')?.textContent, '查看西湖')
      unmount()
      session.dispose()
    }
  })

  test(format + ' pending layouts reveal text but never mount a map until all parents close', t => {
    for (const complete of [true, false]) {
      const { session, push, finish, root, mapMounted, lookup } = stream(t, format)
      push(mdx
        ? '<Stack>\n<Box>\n已到达\n<Map place="杭州" />\n</Box>\n'
        : '::stack\n:::box\n已到达\n::::map{place="杭州"}\n::::\n:::\n')
      const paragraph = root.querySelector('[data-imd-component=Box] p')
      assert.equal(paragraph?.textContent, '已到达')
      assert.equal(mapMounted.mock.callCount(), 0)
      assert.equal(lookup.mock.callCount(), 0)
      assert.equal(session.getSnapshot().pending.length, 1)
      if (complete) push(mdx ? '</Stack>\n' : '::\n')
      finish()
      finish()
      assert.equal(root.querySelector('[data-imd-component=Box] p'), paragraph)
      assert.equal(mapMounted.mock.callCount(), Number(complete))
      assert.equal(lookup.mock.callCount(), Number(complete))
      assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), complete ? [] : ['UNCLOSED_COMPONENT'])
    }
  })

  test(format + ' pending parent, ID conflict and repeated finish preserve first map', t => {
    const { session, push, finish, root, mapMounted, lookup } = stream(t, format)
    const nested = mdx
      ? '<Card>\n<Map id="first" place="杭州" bind="zoom" />'
      : '::card\n:::map{id="first" place="杭州" bind="zoom"}\n:::'
    push(nested + '\n')
    assert.equal(mapMounted.mock.callCount(), 0)
    assert.equal(lookup.mock.callCount(), 0)
    act(() => {
      session.setState('zoom', 12)
    })
    push(mdx ? '</Card>\n' : '::\n')
    const button = root.querySelector<HTMLButtonElement>('.map')!
    assert.deepEqual(mapMounted.mock.calls[0].arguments, [12])
    button.focus()
    act(() => {
      button.click()
    })
    push(mdx ? '<Map id="first" place="重复" />' : '::map{id="first" place="重复"}\n::\n')
    finish()
    finish()
    assert.equal(document.activeElement, button)
    assert.equal(button.textContent, '13')
    assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), ['DUPLICATE_ID'])
    assert.equal(mapMounted.mock.callCount(), 1)
    assert.equal(lookup.mock.callCount(), 1)
  })

  for (const row of cases) {
    test(format + ' recovery: ' + row.id, t => {
      const { session, push, finish, root, cardMounted, mapMounted, lookup } = stream(t, format)
      const input = row[format]
      if (Array.isArray(input)) {
        push(input[0])
        assert.deepEqual(session.getSnapshot().diagnostics, [])
        assert.equal(mapMounted.mock.callCount(), 0)
        assert.equal(lookup.mock.callCount(), 0)
        push(input[1])
      } else for (const ch of input) push(ch)
      finish()
      const expected = row.expect
      assert.equal(lookup.mock.callCount(), expected.serviceCalls)
      let offset = 0
      for (const piece of expected.textInOrder ?? []) {
        const index = (root.textContent ?? '').indexOf(piece, offset)
        assert.ok(index >= offset, piece)
        offset = index + piece.length
      }
      assert.deepEqual([...root.querySelectorAll('article > h2')].map(el => el.textContent), expected.topLevelHeading ? [expected.topLevelHeading] : [])
      assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), expected.diagnostic ? [expected.diagnostic] : [])
      if (expected.codeContains) assert.ok(root.querySelector('pre code')?.textContent?.includes(expected.codeContains))
      if (expected.disabledLabel) assert.equal(root.querySelector('button:disabled')?.textContent, expected.disabledLabel)
      if (expected.zoom) {
        const button = root.querySelector<HTMLButtonElement>('button.map')!
        button.focus()
        act(() => {
          button.click()
        })
        assert.equal(session.getSnapshot().state.zoom, expected.zoom)
        assert.equal(button.textContent, String(expected.zoom))
        assert.equal(document.activeElement, button)
      }
      assert.equal(cardMounted.mock.callCount(), expected.mounts.Card ?? 0)
      assert.equal(mapMounted.mock.callCount(), expected.mounts.Map ?? 0)
    })
  }
}
