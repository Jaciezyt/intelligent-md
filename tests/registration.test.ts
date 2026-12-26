import test from 'node:test'
import assert from 'node:assert/strict'
import { createIntelligentMD, type Registration } from '../packages/runtime/src/index.ts'

const view = { props: ['value'], setup() {} }
const mapped = { component: view, props: { value: 'modelValue' }, events: { change: 'update:modelValue' } }
const array: Registration = {
  ...mapped, encode: { value: (n: number) => [n] }, decode: { change: (xs: number[]) => xs[0] }
}

test('U03: shorthand, explicit, mapped and array Slider share only logical data', () => {
  const variants = [view, { component: view }, mapped, array]
  const runtimes = variants.map(Slider => createIntelligentMD({ components: { Slider } }))
  for (const runtime of runtimes) {
    assert.deepEqual(runtime.contracts, runtimes[0].contracts)
    assert.deepEqual(JSON.parse(JSON.stringify(runtime.contracts)), runtime.contracts)
    assert.doesNotMatch(JSON.stringify(runtime.contracts), /modelValue|setup|encode|decode|component/)
    assert.deepEqual(runtime.contracts[0].model, { prop: 'value', event: 'change' })
    assert.ok(Object.isFrozen(runtime.contracts[0].props.value))
    const session = runtime.open({ documentId: 'u03', format: 'mdx' })
    const binding = session.binding('Slider')
    assert.equal(binding.component, view)
    const mappedView = runtime === runtimes[2] || runtime === runtimes[3]
    assert.deepEqual(binding.events, mappedView ? mapped.events : {})
    assert.deepEqual(binding.props, mappedView ? mapped.props : {})
    session.append('<Slider bind="zoom" />')
    session.finish()
    const info = session.getSnapshot().nodes['root.children[0]']
    const payload = binding.encode.value ? binding.encode.value(9) : 9
    const value = binding.decode.change ? binding.decode.change(payload) : payload
    assert.ok(session.connect(info.key, info.version).emit('change', value))
    assert.equal(session.getSnapshot().state.zoom, 9)
    session.dispose()
  }
  assert.equal(Object.isFrozen(view), false)
})

test('U04: invalid replacement leaves every implementation and version intact', () => {
  const runtime = createIntelligentMD({ components: { Slider: array, Card: view } })
  const session = runtime.open({ documentId: 'u04', format: 'mdx' })
  const slider = session.binding('Slider'), card = session.binding('Card')
  for (const [field, invalid] of Object.entries({
    props: { bogus: 'x' }, events: { input: 'x' }, encode: { value: 1 }, decode: { bogus: String }
  })) {
    assert.throws(() => runtime.replaceComponents({ Card: {}, Slider: { ...array, [field]: invalid } }),
      new RegExp(`Slider\\.${field}\\.`))
  }
  assert.throws(() => runtime.replaceComponents({ Slider: view }))
  assert.throws(() => runtime.replaceComponents({ Card: view, Slider: { component: view, contract: { content: 'none', props: {} } } }))
  assert.equal(session.binding('Card'), card)
  assert.equal(session.binding('Slider'), slider)
  assert.deepEqual(slider.encode.value(9), [9])
  session.dispose()
})
