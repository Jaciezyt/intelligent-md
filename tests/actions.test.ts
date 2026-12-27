import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createIntelligentMD, type Session } from '@intelligent-md/runtime'
import { mapContract, placeInput, point } from '@intelligent-md/map/contract'
import type { Json } from '@intelligent-md/core'

const options = { documentId: 'trip', format: 'mdx' } as const
const map = { ...mapContract, component: 'map' }
function connect(session: Session, index: number) {
  const info = Object.values(session.getSnapshot().nodes)[index]
  return session.connect(info.key, info.version)
}

test('A01: delayed chart, duplicate id, local validation, stale generation and disposal', () => {
  const Chart = { component: 'chart', contract: { content: 'none', props: {} }, actions: {
    highlight: { type: 'object', fields: { index: { type: 'integer', min: 0, required: true } } }
  } } as const
  const session = createIntelligentMD({ components: { Button: 'button', Chart } }).open(options)
  const button = (target: string, index: number) => '<Button action="' + target + '" args={{"index":' + index + '}}>\n选择\n</Button>\n\n'
  session.append(button('b.highlight', 1))
  session.flush()
  const first = connect(session, 0)
  const press = () => first.emit('press', {})
  assert.equal(press(), false)
  session.append(['<Chart id="a" />', '<Chart id="b" />', '<Chart id="b" />', button('b.bad', 1),
    button('c.highlight', 0), button('b.highlight', 10)].join('\n\n'))
  session.finish()
  const hits: string[] = []
  const a = connect(session, 1)
  const b = connect(session, 2)
  a.handle('highlight', () => {
    hits.push('a')
  })
  assert.equal(press(), false)
  const stop = b.handle('highlight', input => {
    if ((input as { index: number }).index >= 3) throw new RangeError()
    hits.push('b')
  })
  assert.equal(hits.length, 0)
  assert.equal(press(), true)
  assert.equal(b.emit('unknown', {}), false)
  for (const i of [3, 4, 5]) assert.equal(connect(session, i).emit('press', {}), false)
  assert.deepEqual(hits, ['b'])
  const codes = session.getSnapshot().diagnostics.map(d => d.code)
  for (const code of ['DUPLICATE_ID', 'INVALID_ACTION', 'UNKNOWN_TARGET', 'ACTION_FAILED']) assert.ok(codes.includes(code), code)
  stop()
  stop()
  assert.equal(press(), false)
  let released = 0
  b.onDispose(() => {
    released++
  })
  b.onDispose(() => {
    throw new Error()
  })
  connect(session, 2)
  b.onDispose(() => {
    released++
  })
  b.handle('highlight', () => {
    hits.push('stale')
  })
  assert.equal(press(), false)
  session.dispose()
  session.dispose()
  assert.equal(released, 2)
})

for (const typed of [true, false]) {
  test('A02/A05: permissions, cancellation, isolation and late completion; typed=' + typed, async () => {
    const calls: { signal: AbortSignal; resolve(value: Json): void }[] = []
    const run = (_: Json, { signal }: { signal: AbortSignal }) => new Promise<Json>(resolve => calls.push({ signal, resolve }))
    const services = { geocode: typed ? { input: placeInput, output: point, run } : run }
    const signal = new AbortController().signal
    const input = { place: '杭州' }
    const location = { lat: 30, lng: 120 }
    for (const mode of ['undeclared', 'missing', 'denied']) {
      const runtime = createIntelligentMD({ components: { Map: mode === 'undeclared' ? { component: 'map', contract: map.contract } : map }, services: mode === 'missing' ? {} : services, authorize: () => mode !== 'denied' })
      const session = runtime.open(options)
      session.append('<Map id="a" />')
      session.finish()
      await assert.rejects(connect(session, 0).call('geocode', input, { signal }), /SERVICE_DENIED/)
      session.dispose()
    }
    const runtime = createIntelligentMD({ components: { Map: map }, services })
    const session = runtime.open(options)
    session.append('<Map id="a" />\n\n<Map id="b" />')
    session.finish()
    const a = connect(session, 0)
    const b = connect(session, 1)
    if (typed) await assert.rejects(a.call('geocode', { place: '' }, { signal }), /INVALID_INPUT/)
    assert.equal(calls.length, 0)
    const commits: Json[] = []
    const old = assert.rejects(a.call('geocode', input, { signal }).then(v => commits.push(v)), /CANCELLED/)
    await Promise.resolve()
    assert.equal(calls.length, 1)
    const newest = a.call('geocode', { place: '西湖' }, { signal }).then(v => commits.push(v))
    const late = assert.rejects(b.call('geocode', input, { signal }), /CANCELLED/)
    await old
    assert.equal(runtime.activeRequests(), 2)
    assert.deepEqual(calls.map(c => c.signal.aborted), [true, false, false])
    calls[1].resolve(location)
    await newest
    calls[0].resolve(null)
    assert.deepEqual(commits, [location])
    const abort = new AbortController()
    const manual = assert.rejects(a.call('geocode', input, { signal: abort.signal }), /CANCELLED/)
    await Promise.resolve()
    abort.abort()
    await manual
    assert.equal(calls[3].signal.aborted, true)
    session.dispose()
    await late
    assert.equal(calls[2].signal.aborted, true)
    calls[2].resolve(location)
    assert.equal(runtime.activeRequests(), 0)
    assert.deepEqual(session.getSnapshot().nodes, {})
  })
}

test('timeout settles even for a non-cooperating provider; invalid output never commits', async () => {
  let n = 0
  const runtime = createIntelligentMD({ components: { Map: map }, timeoutMs: 20, services: {
    geocode: { input: placeInput, output: point, run: () => ++n === 1 ? new Promise<Json>(() => {}) : { lat: 91, lng: 0 } }
  } })
  const session = runtime.open(options)
  session.append('<Map />')
  session.finish()
  const ctx = connect(session, 0)
  const query = () => ctx.call('geocode', { place: '杭州' }, new AbortController())
  await assert.rejects(query(), /SERVICE_TIMEOUT/)
  assert.equal(runtime.activeRequests(), 0)
  await assert.rejects(query(), /INVALID_RESULT/)
  assert.equal(n, 2)
  session.dispose()
})

test('permissions refresh aborts in-flight work and restores only user-initiated actions', async () => {
  let allowed = true
  let hits = 0
  const runtime = createIntelligentMD({ components: { Map: map, Button: 'button' }, maxActive: 1, services: { geocode: () => new Promise<Json>(() => {
    hits++
  }) }, authorize: () => allowed })
  const session = runtime.open(options)
  session.append('<Button action="m.flyTo" args={{"place":"杭州"}}>\n定位\n</Button>\n\n<Map id="m" place="杭州" />')
  session.finish()
  const button = connect(session, 0)
  const target = connect(session, 1)
  const press = () => button.emit('press', {})
  let attempts = 0
  target.handle('flyTo', () => {
    attempts++
  })
  const request = (group: string) => target.call('geocode', { place: '杭州' }, { signal: new AbortController().signal, group })
  const pending = assert.rejects(request('location'), /CANCELLED/)
  await assert.rejects(request('other'), /SERVICE_DENIED/)
  assert.equal(hits, 1)
  allowed = false
  runtime.refreshPermissions()
  await pending
  assert.equal(runtime.activeRequests(), 0)
  assert.equal(Object.values(session.getSnapshot().nodes)[1].props.place, undefined)
  assert.equal(press(), false)
  allowed = true
  runtime.refreshPermissions()
  assert.equal(attempts, 0)
  assert.equal(press(), true)
  assert.equal(attempts, 1)
  session.dispose()
})

test('service schemas fail at registration, a consumer can constrain shorthand output', async () => {
  assert.throws(() => createIntelligentMD({ services: {
    broken: { input: placeInput, output: { type: 'integer', min: 1, max: 0 }, run: () => null }
  } }), /services.broken.output/)
  const session = createIntelligentMD({ components: { Map: map }, services: { geocode: () => ({ lat: 91, lng: 0 }) } }).open(options)
  session.append('<Map />')
  session.finish()
  await assert.rejects(connect(session, 0).call('geocode', {}, { signal: new AbortController().signal, output: point }), /INVALID_RESULT/)
  assert.equal(session.getSnapshot().diagnostics[0].code, 'INVALID_RESULT')
  session.dispose()
})

test('services pass through bounded domain error codes and mask arbitrary error messages', async () => {
  let step = 0
  const Widget = { component: 'widget', contract: { content: 'none', props: {} }, services: ['lookup'] } as const
  const session = createIntelligentMD({
    components: { Widget },
    services: {
      lookup: () => {
        step++
        if (step === 1) throw new Error('CITY_NOT_FOUND')
        if (step === 2) throw new Error('ACTION_FAILED')
        throw new Error('https://secret.internal/token=123')
      }
    }
  }).open(options)
  session.append('<Widget />')
  session.finish()
  const ctx = connect(session, 0)
  await assert.rejects(ctx.call('lookup', {}, { signal: new AbortController().signal }), /^Error: CITY_NOT_FOUND$/)
  assert.equal(session.getSnapshot().diagnostics[0].code, 'CITY_NOT_FOUND')
  await assert.rejects(ctx.call('lookup', {}, { signal: new AbortController().signal }), /^Error: SERVICE_FAILED$/)
  await assert.rejects(ctx.call('lookup', {}, { signal: new AbortController().signal }), /^Error: SERVICE_FAILED$/)
  assert.equal(session.getSnapshot().diagnostics[0].code, 'SERVICE_FAILED')
  session.dispose()
})
