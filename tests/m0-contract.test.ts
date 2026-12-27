import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { assertShape, createCatalog, ContractError, matches, parseLiteral, type ComponentContract, type Shape } from '@intelligent-md/core'

const level = { type: 'integer', min: 0, max: 8 } as const
const reading: Shape = {
  type: 'object',
  fields: {
    name: { type: 'string', minLength: 1, maxLength: 4, required: true },
    mode: { type: 'enum', values: ['near', 'far'] },
    samples: { type: 'array', items: level, minLength: 1, maxLength: 2, nullable: true }
  }
}
const meter: ComponentContract = {
  name: 'AirMeter',
  aliases: ['air-meter', 'gauge'],
  content: 'none',
  props: { value: { ...level, default: 0 }, reading },
  model: { prop: 'value', event: 'change' },
  events: { change: level },
  actions: { apply: reading },
  services: ['demo.read'],
  requires: { actions: { apply: ['demo.read'] } }
}

test('核心：无 DOM，JSON 不接受计算或非有限数，字段可选不等于可空', () => {
  assert.equal('window' in globalThis || 'document' in globalThis, false)
  for (const raw of ['1 + 1', 'NaN', '1e400', '[1e400]', 'true;', 'user.x', '{"x":0,}', '() => 0']) {
    assert.throws(() => parseLiteral(raw), raw)
  }
  assert.deepEqual(parseLiteral('["0", 0, false, null]'), ['0', 0, false, null])
  for (const data of [{ name: '雾' }, { name: '雾', samples: null }, { name: '雾', mode: 'far', samples: [0, 8] }]) {
    assert.equal(matches(reading, data), true)
  }
  for (const data of [{}, { name: '' }, { name: 'abcde' }, { name: null }, { name: '雾', mode: 'other' },
    { name: '雾', extra: false }, ...[[], new Array(1), [0, 1, 2], [1.5], [-1], [9], [NaN], ['0']].map(samples => ({ name: '雾', samples }))]) {
    assert.equal(matches(reading, data), false, JSON.stringify(data))
  }
})

test('注册失败指出声明字段，已有别名、默认值与事件不受影响', () => {
  const before = JSON.stringify(meter)
  const registry = createCatalog([meter])
  const invalid: [Partial<ComponentContract>, string][] = [
    [{ aliases: ['gauge', 'gauge'] }, 'aliases[1]'],
    [{ props: { value: { ...level, default: 9 } } }, 'props.value.default'],
    [{ events: {} }, 'model.event'],
    [{ events: { change: { ...level, max: 7 } } }, 'model.event'],
    [{ requires: { actions: { apply: ['missing.read'] } } }, 'requires.actions.apply'],
    [{ props: { action: level } }, 'props.action'],
    [{ props: { windSpeed: level, 'wind-speed': level } }, 'props.wind-speed'],
    [{ actions: { apply: level } }, 'actions.apply'],
    [{ props: { value: { type: 'array', items: { ...level, default: 0.5 } } } }, 'props.value.items.default']
  ]
  for (const [patch, field] of invalid) {
    assert.throws(() => createCatalog([{ ...meter, ...patch }]),
      (err: unknown) => err instanceof ContractError && err.path.startsWith('AirMeter.' + field), field)
  }
  assert.throws(() => createCatalog([meter, { ...meter, name: 'RainGauge', aliases: ['gauge'] }]), /RainGauge.aliases/)
  for (const key of ['gauge', 'air-meter', 'AirMeter']) assert.deepEqual(registry.get(key), meter)
  assert.equal(JSON.stringify(meter), before)
})

test('matches bounds recursive depth and assertShape tolerates explicit undefined optional keys', () => {
  const cyclicShape: { type: 'object'; fields: Record<string, Shape> } = { type: 'object', fields: {} }
  cyclicShape.fields.self = cyclicShape
  const cyclicValue: Record<string, unknown> = {}
  cyclicValue.self = cyclicValue
  assert.equal(matches(cyclicShape, cyclicValue), false)
  assert.doesNotThrow(() => assertShape({
    type: 'number',
    min: undefined,
    max: undefined,
    required: undefined,
    nullable: undefined,
    default: undefined
  }))
})
