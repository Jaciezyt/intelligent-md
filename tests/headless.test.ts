import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

test('P04: public entries load and dispatch with browser packages unavailable', async t => {
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (/^(?:@intelligent-md\/(?:vue|components)|@vue|vue|element-plus|reka-ui|leaflet|jsdom)(?:\/|$)/.test(specifier)) {
        throw new Error('UI import in a headless package: ' + specifier)
      }
      return next(specifier, context)
    }
  })
  t.after(() => hook.deregister())
  assert.equal('document' in globalThis, false)
  const { createIntelligentMD } = await import('@intelligent-md/runtime')
  const { parse } = await import('@intelligent-md/parser')
  const { matches } = await import('@intelligent-md/core')
  assert.ok(matches({ type: 'integer' }, 9))
  const runtime = createIntelligentMD({ components: { Slider: {}, Button: {}, Map: {
    component: {}, contract: { content: 'none', props: { place: { type: 'string' } } },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string' } } } }
  } } })
  for (const format of ['mdx', 'mdc'] as const) {
    const source = readFileSync(new URL('../docs/plan/examples/hangzhou.' + format, import.meta.url), 'utf8')
    const expected = JSON.parse(readFileSync(new URL('../docs/plan/examples/hangzhou.tree.json', import.meta.url), 'utf8'))
    assert.deepEqual(parse({ source, format, final: true, catalog: runtime.contracts }).tree, expected)
    const session = runtime.open({ format, documentId: 'headless', initialState: { zoom: 8 } })
    session.append(source); session.finish()
    const info = Object.values(session.getSnapshot().nodes)[0]
    assert.equal(session.connect(info.key, info.version).emit('change', 9), true)
    assert.equal(session.getSnapshot().state.zoom, 9)
    session.dispose()
    assert.deepEqual(session.instances(), [])
  }
})
