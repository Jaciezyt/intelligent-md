import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

test('P04: public entries load and dispatch with browser packages unavailable', async t => {
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (/^(?:@intelligent-md\/(?:vue|react|components)|@vue|vue|react|react-dom|element-plus|reka-ui|leaflet|jsdom)(?:\/|$)/.test(specifier)
        || /\/kits\/(?:map|function-plot)\/src\/(?:view|canvas|leaflet|index|react|react-canvas)\.ts$/.test(specifier)) {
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
  const { mapContract, mapFallback } = await import('@intelligent-md/map/contract')
  const { functionPlotContract, expressionSyntax } = await import('@intelligent-md/function-plot/contract')
  const { compileExpression } = await import('@intelligent-md/function-plot/expression')
  assert.equal(compileExpression('2*x+1')(3, new Map()), 7)
  assert.ok(expressionSyntax.unary.includes('sin'))
  assert.equal(mapFallback({ place: '杭州' }), '杭州')
  assert.equal(mapFallback({}), '地图不可用')
  const custom = createIntelligentMD({ layouts: false, components: {
    FunctionPlot: { ...functionPlotContract, component: 'host-plot' },
    Map: { ...mapContract, fallback: mapFallback, component: 'host-map' }
  } })
  assert.deepEqual(custom.contracts.map(c => c.name), ['FunctionPlot', 'Map'])
  const runtime = createIntelligentMD({ components: { Slider: {}, Button: {}, Map: {
    component: {},
    contract: { content: 'none', props: { place: { type: 'string' } } },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string' } } } }
  } } })
  for (const format of ['mdx', 'mdc'] as const) {
    const source = readFileSync(new URL('../docs/examples/hangzhou.' + format, import.meta.url), 'utf8')
    const expected = JSON.parse(readFileSync(new URL('../docs/examples/hangzhou.tree.json', import.meta.url), 'utf8'))
    assert.deepEqual(parse({ source, format, final: true, catalog: runtime.contracts }).tree, expected)
    const session = runtime.open({ format, documentId: 'headless', initialState: { zoom: 8 } })
    session.append(source)
    session.finish()
    const info = Object.values(session.getSnapshot().nodes)[0]
    assert.equal(session.connect(info.key, info.version).emit('change', 9), true)
    assert.equal(session.getSnapshot().state.zoom, 9)
    session.dispose()
    assert.deepEqual(session.instances(), [])
  }
})
