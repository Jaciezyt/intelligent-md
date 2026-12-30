import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { DiagnosticEvent } from '@intelligent-md/core'
import { createBlogStore, createIntelligentMD, type Registration, type Runtime, type Session } from '../packages/runtime/src/index.ts'

const read = (name: string) => readFileSync(new URL('../docs/examples/' + name, import.meta.url), 'utf8')
const map: Registration = {
  component: {},
  contract: {
    content: 'none',
    props: { place: { type: 'string' }, zoom: { type: 'number', default: 8 } },
    events: { change: { type: 'number' } },
    model: { prop: 'zoom', event: 'change' }
  },
  actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } }
}
const components = { Slider: {}, Map: map, Button: {}, Card: {} }
const slider = '<Slider bind="zoom" />'
function open(runtime: Runtime, source = slider, initialState = {}) {
  const session = runtime.open({ documentId: 'same', format: 'mdx', initialState })
  session.append(source)
  session.finish()
  return session
}
function node(s: Session, index = 0) {
  return s.getSnapshot().nodes[`root.children[${index}]`]
}
function connect(s: Session, index = 0) {
  const { key, version } = node(s, index)
  return s.connect(key, version)
}

for (const format of ['mdx', 'mdc'] as const) {
  test(`P04 ${format}: hand-written tree, shared state and no DOM`, () => {
    const runtime = createIntelligentMD({ components })
    const s = runtime.open({ documentId: 'trip', format, initialState: { zoom: 8 } })
    s.append(read(`hangzhou.${format}`))
    assert.equal(s.getSnapshot().phase, 'open')
    s.finish()
    const first = s.getSnapshot()
    assert.deepEqual(first.tree, JSON.parse(read('hangzhou.tree.json')))
    assert.deepEqual(first.diagnostics, [])
    assert.deepEqual(node(s, 1).props, { min: 0, max: 18, value: 8, step: 1 })
    assert.deepEqual(node(s, 2).props, { place: '杭州', zoom: 8 })
    assert.equal(node(s, 3).disabled, true)
    assert.equal(connect(s, 3).emit('press', {}), false)
    const ctx = connect(s, 1)
    assert.ok(ctx.emit('change', 13))
    assert.equal(node(s, 2).props.zoom, 13)
    const last = s.getSnapshot()
    s.finish()
    s.append('ignored')
    s.setState('zoom', 13)
    assert.equal(s.getSnapshot(), last)
    assert.equal(first.state.zoom, 8)
    assert.equal(last.tree, first.tree)
    assert.ok(Object.isFrozen(last.nodes['root.children[1]'].props))
    s.dispose()
    s.dispose()
    assert.equal(ctx.emit('change', 10), false)
    assert.equal(s.getSnapshot().phase, 'disposed')
    assert.deepEqual(s.getSnapshot().state, {})
  })
}

test('U03/U04: atomic replacement invalidates changed instances only, including stale reconnects', () => {
  const runtime = createIntelligentMD({ components })
  const s = open(runtime, read('hangzhou.mdx'), { zoom: 8 })
  const old = connect(s, 1)
  const other = connect(s, 2)
  let disposed = 0
  old.onDispose(() => disposed++)
  assert.ok(old.emit('change', 9))
  const before = s.getSnapshot()
  const prev = node(s, 1)
  assert.throws(() => runtime.replaceComponents({ ...components, Slider: { component: {}, events: { unknown: 'x' } } }))
  for (const invalid of [NaN, '9', [], [9], 19, -1, undefined]) assert.equal(old.emit('change', invalid), false)
  assert.equal(old.emit('input', 9), false)
  assert.deepEqual(s.getSnapshot().state, before.state)
  assert.equal(s.getSnapshot().revision, before.revision + 1)
  assert.equal(s.getSnapshot().diagnostics[0].nodeKey, prev.key)
  assert.equal(s.getSnapshot().diagnostics[0].code, 'INVALID_EVENT')
  assert.ok(old.emit('change', 9))
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  const next = { ...components, Map: { ...map }, Slider: { component: {}, encode: { value: (n: number) => [n] } } }
  runtime.replaceComponents(next)
  assert.equal(disposed, 1)
  assert.equal(node(s, 1).key, prev.key)
  assert.equal(node(s, 1).version, prev.version + 1)
  assert.equal(node(s, 1).props.value, 9)
  const fresh = connect(s, 1)
  runtime.replaceComponents({ ...next, Slider: { ...next.Slider, encode: { ...next.Slider.encode } } })
  assert.equal(s.connect(prev.key, prev.version).emit('change', 11), false)
  assert.equal(old.emit('change', 11), false)
  assert.ok(fresh.emit('change', 10))
  assert.ok(other.emit('change', 12))
  assert.equal(node(s, 1).props.value, 12)
  s.dispose()
})

test('contract-only view: no live context, stable identity and resolved diagnostics on replacement', () => {
  const events: DiagnosticEvent[] = []
  const runtime = createIntelligentMD({ components, onDiagnostic: e => events.push(e) })
  const s = open(runtime, read('hangzhou.mdx'), { zoom: 8 })
  const ctx = connect(s, 2)
  const peer = connect(s, 1)
  const key = node(s, 2).key
  ctx.report('INVALID_CONVERSION', 'decode:change')
  runtime.replaceComponents({ ...components, Map: { ...map, component: null } })
  assert.equal(node(s, 2).available, false)
  assert.equal(node(s, 2).key, key)
  assert.equal(connect(s, 2).emit('change', 10), false)
  assert.equal(ctx.emit('change', 10), false)
  assert.ok(peer.emit('change', 11))
  assert.deepEqual(s.getSnapshot().diagnostics.map(d => d.code), ['UNAVAILABLE_COMPONENT'])
  runtime.replaceComponents(components)
  assert.equal(node(s, 2).props.zoom, 11)
  assert.equal(node(s, 2).available, true)
  assert.deepEqual(events.map(e => e.kind), ['added', 'resolved', 'added', 'resolved'])
  s.dispose()
})

test('same external ID, generation, unmount and disposal are independent', () => {
  const runtime = createIntelligentMD({ components })
  const a = open(runtime)
  const b = open(runtime)
  const old = connect(a)
  const fresh = connect(a)
  const other = connect(b)
  old.dispose()
  assert.equal(old.emit('change', 7), false)
  assert.ok(fresh.emit('change', 8))
  assert.equal(b.getSnapshot().state.zoom, 0)
  assert.equal(a.connect(node(b).key, node(b).version).emit('change', 3), false)
  fresh.dispose()
  assert.equal(fresh.emit('change', 5), false)
  assert.equal(node(a).props.value, 8)
  a.dispose()
  assert.ok(other.emit('change', 9))
  b.dispose()
})

test('host priority, conflicting readers, step and bounds on all active writers', () => {
  const runtime = createIntelligentMD({ components, bindingFallback: 'strict' })
  const s = open(runtime, [
    '<Slider bind="zoom" label="比例" value={2} max={18} />',
    '<Slider bind="zoom" max={10} />', '<Slider bind="zoom" step={2} />'
  ].join('\n\n'), { zoom: 12 })
  assert.equal(node(s).props.value, 12)
  assert.equal(node(s, 1).available, false)
  const problem = s.getSnapshot().diagnostics[0]
  assert.equal(problem.code, 'INVALID_BINDING')
  assert.equal(problem.nodeKey, node(s, 1).key)
  assert.ok(problem.range)
  const ctx = connect(s)
  assert.equal(ctx.emit('change', 13), false)
  s.setState('zoom', 20)
  assert.equal(node(s).props.value, 12)
  assert.ok(ctx.emit('change', 10))
  assert.equal(node(s, 1).available, true)
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  assert.equal(ctx.emit('change', 12), false)
  s.dispose()
})

test('invalid slider constraints and off-grid initial values never reach a live view', () => {
  const r = createIntelligentMD({ components })
  for (const attrs of ['min={0} max={0}', 'min={2} max={1}', 'step={0}', 'step={-1}', 'step={2} value={3}', 'value={101}']) {
    const s = open(r, `<Slider bind="zoom" ${attrs} />`)
    assert.equal(node(s).available, false, attrs)
    assert.deepEqual(s.getSnapshot().state, {})
    s.dispose()
  }
  const decimal = open(r, '<Slider bind="zoom" step={0.1} value={0.3} />')
  assert.equal(decimal.getSnapshot().state.zoom, 0.3)
  assert.ok(connect(decimal).emit('change', 0.4))
  decimal.dispose()
})

test('ordinary and invalid actions differ; inline links and nested controls stay static', () => {
  const s = open(createIntelligentMD({ components }), [
    '<Button>\n普通\n</Button>', '<Button action="bad">\n错误\n</Button>',
    '<Button>\n[文本](https://example.org)\n</Button>', `<Button>\n${slider}\n</Button>`
  ].join('\n\n'))
  assert.ok(connect(s).emit('press', undefined))
  assert.equal(node(s, 1).disabled, true)
  assert.equal(Object.keys(s.getSnapshot().nodes).length, 4)
  assert.deepEqual(s.getSnapshot().state, {})
  assert.equal(s.getSnapshot().diagnostics.filter(d => d.code === 'INVALID_CONTENT').length, 2)
  s.dispose()
})

test('F02: throwing host, subscriber, cleanup; render reports deduplicate and resolve by field', () => {
  const events: DiagnosticEvent[] = []
  const s = open(createIntelligentMD({ components, onDiagnostic(e) {
    events.push(e)
    throw Error()
  } }))
  const ctx = connect(s)
  const revisions: number[] = []
  s.subscribe(() => {
    throw Error()
  })
  const unsubscribe = s.subscribe(next => {
    revisions.push(next.revision)
    ctx.report('INVALID_CONVERSION', 'encode:value')
  })
  ctx.report('INVALID_CONVERSION', 'encode:value')
  ctx.report('INVALID_CONVERSION', 'decode:change')
  assert.deepEqual(revisions, [2, 3, 4])
  assert.equal(events.filter(e => e.diagnostic.code === 'SUBSCRIBER_FAILED').length, 1)
  assert.equal(events[0].diagnostic.range?.start, 0)
  unsubscribe()
  ctx.report('RENDER_FAILED')
  const fresh = connect(s)
  ctx.resolve('RENDER_FAILED')
  assert.equal(events.length, 4)
  fresh.resolve('RENDER_FAILED')
  fresh.resolve('INVALID_CONVERSION', 'encode:value')
  fresh.resolve('INVALID_CONVERSION', 'encode:value')
  assert.deepEqual(events.slice(4).map(e => e.kind), ['resolved', 'resolved'])
  assert.equal(s.getSnapshot().diagnostics.filter(d => d.code === 'INVALID_CONVERSION').length, 1)
  let cleaned = 0
  fresh.onDispose(() => {
    throw Error()
  })
  fresh.onDispose(() => cleaned++)
  s.dispose()
  assert.equal(cleaned, 1)
})

test('limits are copied at open, and resolving a pending limit preserves connected state', () => {
  const runtime = createIntelligentMD({ components })
  const limits = { maxPendingLength: 7 }
  const s = runtime.open({ format: 'mdx', documentId: 'limit', limits })
  limits.maxPendingLength = 200
  s.append(slider + '\n\n<Map place="杭')
  s.flush()
  const ctx = connect(s)
  assert.equal(s.getSnapshot().diagnostics[0].code, 'PENDING_LIMIT')
  assert.equal(Object.keys(s.getSnapshot().nodes).length, 1)
  s.append('州" bind="zoom" />')
  s.finish()
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  assert.ok(ctx.emit('change', 9))
  assert.equal(node(s, 1).props.zoom, 9)
  s.dispose()
})

test('re-entrant dispose delivers final snapshot, action emit clears INVALID_EVENT and range validation is shape-driven', () => {
  const Volume = {
    component: 'volume',
    contract: {
      content: 'none',
      model: { prop: 'level', event: 'change' },
      events: { change: { type: 'number' } },
      props: {
        level: { type: 'number', default: 2 },
        min: { type: 'number', default: 0 },
        max: { type: 'number', default: 10 },
        step: { type: 'number', default: 2 }
      }
    }
  } as const
  const CustomSlider = {
    component: 'slider',
    contract: {
      content: 'none',
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'number' } },
      props: { value: { type: 'number', default: 5 } }
    }
  } as const
  const Panel = {
    component: 'panel',
    contract: { content: 'none', props: {} },
    actions: { ping: { type: 'object', fields: {} } }
  } as const
  const runtime = createIntelligentMD({ components: { Volume, Slider: CustomSlider, Panel, Button: 'button' }, bindingFallback: 'strict' })
  const s = runtime.open({ format: 'mdx', documentId: 'edge' })
  s.append('<Volume bind="vol" />\n\n<Slider bind="plain" />\n\n<Panel id="p" />\n\n<Button action="p.ping">\n点我\n</Button>')
  s.finish()
  const vol = connect(s, 0)
  const plain = connect(s, 1)
  const panel = connect(s, 2)
  const btn = connect(s, 3)
  assert.equal(vol.emit('change', 3), false)
  assert.equal(vol.emit('change', 4), true)
  assert.equal(plain.emit('change', 7.5), true)
  let hits = 0
  panel.handle('ping', () => {
    hits++
  })
  assert.equal(btn.emit('press', 'bad'), false)
  assert.ok(s.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'))
  assert.equal(btn.emit('press', undefined), true)
  assert.equal(hits, 1)
  assert.equal(s.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'), false)
  const phases: string[] = []
  s.subscribe(frame => {
    phases.push(frame.phase)
    if (frame.state.vol === 6) s.dispose()
  })
  s.setState('vol', 6)
  assert.deepEqual(phases, ['finished', 'disposed'])
})

test('bindingFallback snap aligns shared numeric constraints and snaps off-grid/peer-clamped writes cleanly', () => {
  const runtime = createIntelligentMD({ components })
  const s = open(runtime, [
    '<Slider bind="progress" label="进度" value={80} />',
    '<Slider bind="progress" label="微调" min={0} max={100} step={5} />'
  ].join('\n\n'))
  assert.equal(node(s, 0).props.step, 5)
  assert.equal(node(s, 1).props.step, 5)
  const first = connect(s, 0)
  const second = connect(s, 1)
  assert.equal(first.emit('change', 52), true)
  assert.equal(s.getSnapshot().state.progress, 50)
  assert.equal(second.emit('change', 53), true)
  assert.equal(s.getSnapshot().state.progress, 55)
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  assert.equal(first.emit('change', 101), false)
  assert.equal(first.emit('change', NaN), false)
  assert.equal(s.getSnapshot().diagnostics[0]?.code, 'INVALID_EVENT')
  assert.equal(second.emit('change', 60), true)
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  assert.equal(s.getSnapshot().state.progress, 60)
  s.dispose()

  // Shifted min + step intersection: even numbers [0..100] ∩ [5..99] => min=6, max=98, step=2
  const shifted = open(runtime, [
    '<Slider bind="v" min={0} max={100} step={2} value={10} />',
    '<Slider bind="v" min={5} max={99} step={1} />'
  ].join('\n\n'))
  assert.equal(node(shifted, 0).props.min, 6)
  assert.equal(node(shifted, 0).props.max, 98)
  assert.equal(node(shifted, 0).props.step, 2)
  assert.equal(node(shifted, 1).props.min, 6)
  assert.equal(node(shifted, 1).props.max, 98)
  assert.equal(node(shifted, 1).props.step, 2)
  const shiftedCtx = connect(shifted, 0)
  assert.equal(shiftedCtx.emit('change', 2), true)
  assert.equal(shifted.getSnapshot().state.v, 6)
  assert.equal(shiftedCtx.emit('change', 99), true)
  assert.equal(shifted.getSnapshot().state.v, 98)
  shifted.dispose()

  // Decimal step intersection: step=0.1 ∩ step=0.25 => step=0.5
  const dec = open(runtime, [
    '<Slider bind="d" min={0} max={1} step={0.1} value={0.5} />',
    '<Slider bind="d" min={0} max={1} step={0.25} />'
  ].join('\n\n'))
  assert.equal(node(dec, 0).props.step, 0.5)
  assert.equal(connect(dec, 0).emit('change', 0.3), true)
  assert.equal(dec.getSnapshot().state.d, 0.5)
  dec.dispose()

  // Single-point intersection [0..10] ∩ [10..20] = {10}: never projects invalid min === max
  const single = open(runtime, [
    '<Slider bind="p" min={0} max={10} value={10} />',
    '<Slider bind="p" min={10} max={20} />'
  ].join('\n\n'))
  assert.equal(node(single, 0).props.min, 0)
  assert.equal(node(single, 0).props.max, 10)
  assert.equal(connect(single, 0).emit('change', 4), true)
  assert.equal(single.getSnapshot().state.p, 10)
  single.dispose()

  // Unbound control off-step write snaps cleanly
  const unbound = open(runtime, '<Slider min={0} max={100} step={5} value={50} />')
  assert.equal(connect(unbound, 0).emit('change', 52), true)
  assert.equal(node(unbound, 0).props.value, 50)
  assert.deepEqual(unbound.getSnapshot().diagnostics, [])
  unbound.dispose()
})

test('bindingFallback keep suppresses peer/step errors while preserving strict override and blog alignment', () => {
  const runtime = createIntelligentMD({ components, bindingFallback: 'keep' })
  const s = open(runtime, [
    '<Slider bind="progress" value={50} />',
    '<Slider bind="progress" min={0} max={100} step={5} />'
  ].join('\n\n'))
  assert.equal(node(s, 0).props.step, 1)
  const ctx = connect(s, 0)
  assert.equal(ctx.emit('change', 51), false)
  assert.equal(s.getSnapshot().state.progress, 50)
  assert.deepEqual(s.getSnapshot().diagnostics, [])
  assert.equal(ctx.emit('change', 101), false)
  assert.equal(s.getSnapshot().diagnostics[0]?.code, 'INVALID_EVENT')
  s.dispose()

  // Per-session override over runtime default
  const strictSession = runtime.open({ documentId: 'strict-override', format: 'mdx', bindingFallback: 'strict' })
  strictSession.append('<Slider bind="p" value={50} />\n\n<Slider bind="p" min={0} max={100} step={5} />')
  strictSession.finish()
  assert.equal(connect(strictSession, 0).emit('change', 51), false)
  assert.equal(strictSession.getSnapshot().diagnostics[0]?.code, 'INVALID_EVENT')
  strictSession.dispose()

  // BlogStore shares identical default snap + prop alignment and strict opt-out
  const store = createBlogStore({ components })
  let notifications = 0
  store.subscribe(() => notifications++)
  const c1 = store.mount({ key: 's1', name: 'Slider', bind: 'b', props: { value: 80, min: 0, max: 100, step: 1 } })
  const c2 = store.mount({ key: 's2', name: 'Slider', bind: 'b', props: { value: 80, min: 0, max: 100, step: 5 } })
  assert.ok(notifications >= 1)
  assert.equal(store.alignProps('b', 'Slider', { value: 80, min: 0, max: 100, step: 1 }).step, 5)
  assert.equal(c1.emit('change', 53), true)
  assert.equal(store.getState('b'), 55)
  c2.dispose()
  assert.equal(store.alignProps('b', 'Slider', { value: 55, min: 0, max: 100, step: 1 }).step, 1)
  store.dispose()

  const strictStore = createBlogStore({ components, bindingFallback: 'strict' })
  const sc1 = strictStore.mount({ key: 's1', name: 'Slider', bind: 'b', props: { value: 80, min: 0, max: 100, step: 1 } })
  strictStore.mount({ key: 's2', name: 'Slider', bind: 'b', props: { value: 80, min: 0, max: 100, step: 5 } })
  assert.equal(strictStore.alignProps('b', 'Slider', { value: 80, min: 0, max: 100, step: 1 }).step, 1)
  assert.equal(sc1.emit('change', 53), false)
  assert.equal(strictStore.getState('b'), 80)
  strictStore.dispose()
})
