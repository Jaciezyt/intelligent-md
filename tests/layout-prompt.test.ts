import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { parse } from '@intelligent-md/parser'
import { mapContract } from '@intelligent-md/map/contract'

const read = (format: string) => readFileSync(new URL('../docs/examples/layout.' + format, import.meta.url), 'utf8')
const formats = ['mdx', 'mdc'] as const
const components = { Slider: 'input', Button: 'button' }

test('built-in layouts: equal trees, stable bindings, no DOM or framework required', () => {
  const runtime = createIntelligentMD({ components })
  const [mdx, mdc] = formats.map(format => parse({ format, source: read(format), final: true, catalog: runtime.contracts }))
  assert.deepEqual(mdx.diagnostics, [])
  assert.deepEqual(mdc.diagnostics, [])
  assert.deepEqual(mdx.tree, mdc.tree)
  assert.equal('document' in globalThis, false)
  const session = runtime.open({ documentId: 'a', format: 'mdx' })
  const builtins = ['Stack', 'Row', 'Grid', 'Box', 'Spacer', 'Divider']
  assert.deepEqual(runtime.contracts.filter(c => c.layout).map(c => c.name).sort(), builtins.sort())
  const grid = session.binding('Grid')
  assert.equal(grid.builtinLayout, 'Grid')
  runtime.replaceComponents({ ...components, Slider: {} })
  assert.equal(session.binding('Grid'), grid)
  runtime.replaceComponents({ ...components, Grid: 'section' })
  assert.equal(session.binding('Grid').builtinLayout, undefined)
  assert.equal(session.binding('Grid').contract, grid.contract)
  runtime.replaceComponents(components)
  assert.equal(session.binding('Grid').builtinLayout, 'Grid')
  session.dispose()
})

test('layout opt-out, explicit contracts and host aliases take precedence', () => {
  const empty = createIntelligentMD({ layouts: false })
  assert.deepEqual(empty.contracts, [])
  assert.deepEqual(JSON.parse(empty.generatePrompt({ format: 'mdx' })), { format: 'mdx', components: {} })
  const custom = createIntelligentMD({ components: {
    Grid: { component: {}, contract: { content: 'none', props: {} } },
    Flow: { component: {}, contract: { aliases: ['row'], content: 'blocks', props: {} } }
  } })
  assert.equal(custom.contracts.find(c => c.name === 'Grid')!.layout, undefined)
  assert.equal(custom.contracts.some(c => c.name === 'Row'), false)
  assert.equal(custom.contracts.find(c => c.name === 'Stack')!.layout, true)
})

for (const format of formats) {
  const mdx = format === 'mdx'
  test(format + ' layout: defaults, duplicate, undeclared style and nested state', () => {
    const session = createIntelligentMD({ components }).open({ documentId: 'a', format })
    const first = mdx ? '<Grid columns={-1} gap="bad" gap="lg" style="color:red">\n<Slider bind="zoom" />\n'
      : '::grid{:columns="-1" gap="bad" gap="lg" style="color:red"}\n:::slider{bind="zoom"}\n:::\n'
    session.append(first)
    session.flush()
    assert.equal(session.getSnapshot().pending.length, 1)
    assert.deepEqual(session.getSnapshot().nodes, {})
    assert.deepEqual(session.getSnapshot().state, {})
    session.append((mdx ? '</Grid>' : '::') + '\n\n## 后文')
    session.finish()
    const frame = session.getSnapshot()
    assert.deepEqual(frame.diagnostics.map(d => d.code), ['INVALID_PROP', 'INVALID_PROP', 'DUPLICATE_PROP', 'INVALID_PROP'])
    assert.equal(frame.tree.children[1].type, 'heading')
    const [grid, slider] = Object.values(frame.nodes)
    assert.deepEqual(grid.props, { columns: 1, gap: 'md' })
    assert.ok(session.connect(slider.key, slider.version).emit('change', 12))
    assert.equal(session.getSnapshot().state.zoom, 12)
    session.dispose()
  })

  test(format + ' G01: deterministic public shapes, logical events, no private metadata', () => {
    const data = { component: 'PRIVATE', contract: {
      description: 'PRIVATE',
      examples: { mdx: 'PRIVATE' },
      content: 'none',
      props: {
        choices: { type: 'array', minLength: 1, items: { type: 'object', fields: {
          value: { type: 'enum', values: ['A', 'B'], required: true, internal: 'PRIVATE' }
        } } },
        active: { type: 'boolean', nullable: true, default: null }
      }
    } } as const
    const runtime = createIntelligentMD({ components: { ...components, DataList: data } })
    const raw = runtime.generatePrompt({ format })
    const { components: tags, attributes } = JSON.parse(raw)
    const slider = tags[mdx ? 'Slider' : 'slider']
    const grid = tags[mdx ? 'Grid' : 'grid']
    const list = tags[mdx ? 'DataList' : 'data-list']
    assert.equal(grid.content, 'blocks')
    assert.deepEqual(grid.props.columns, { type: 'integer', min: 1, max: 6, default: 1 })
    assert.deepEqual(list.props.choices.items.fields.value, { type: 'enum', values: ['A', 'B'], required: true })
    assert.deepEqual(list.props.active, { type: 'boolean', nullable: true, default: null })
    assert.deepEqual(slider.model, { prop: 'value', event: 'change' })
    assert.equal(slider.events.change.type, 'number')
    assert.equal(attributes.bind.type, 'string')
    assert.equal(attributes.action, undefined)
    assert.doesNotMatch(raw, /PRIVATE|modelValue|update:|description|examples|encode|decode/)
    runtime.replaceComponents({ DataList: data, Button: 'button', Slider: {
      component: 'PRIVATE',
      props: { value: 'modelValue' },
      events: { change: 'update:modelValue' }
    } })
    assert.equal(runtime.generatePrompt({ format }), raw)
  })

  test(format + ' G01: capabilities follow the current view and document permissions', () => {
    let calls = 0
    let permitted = true
    const Map = { ...mapContract, component: 'PRIVATE' }
    const visible = { ...components, Map }
    const runtime = createIntelligentMD({ components: visible, services: { geocode: () => {
      calls++
      return null
    } }, authorize: (_, name, doc) => name === 'Map' && permitted && doc === 'trip' })
    const tag = mdx ? 'Map' : 'map'
    const schema = (documentId: string) => JSON.parse(runtime.generatePrompt({ format, documentId }))
    const full = schema('trip')
    assert.equal(full.components[tag].props.place.type, 'string')
    assert.equal(full.components[tag].actions.flyTo.fields.place.required, true)
    assert.equal(full.attributes.args.type, 'object')
    assert.doesNotMatch(JSON.stringify(full), /geocode|PRIVATE|trip/)
    const denied = schema('other')
    assert.equal(denied.components[tag].props.place, undefined)
    assert.equal(denied.components[tag].props.markers.items.fields.lat.min, -90)
    assert.equal(denied.components[tag].props.routes.items.fields.points.minLength, 2)
    assert.deepEqual(Object.keys(denied.components[tag].actions), ['fitBounds'])
    assert.deepEqual(denied, JSON.parse(createIntelligentMD({ components: visible }).generatePrompt({ format })))
    permitted = false
    assert.deepEqual(schema('trip'), denied)
    runtime.replaceComponents({ ...components, Map: { ...Map, component: null } })
    assert.equal(schema('trip').components[tag], undefined)
    assert.equal(schema('trip').attributes.action, undefined)
    assert.equal(calls, 0)
  })
}

test('G01: omit a component with an unavailable required or model prop, reject unknown formats', () => {
  const runtime = createIntelligentMD({ layouts: false, components: {
    Report: { component: {}, contract: { content: 'none', props: { text: { type: 'string', required: true } } }, services: ['read'], requires: { props: { text: ['read'] } } },
    RemoteDial: {
      component: {},
      contract: {
        content: 'none',
        props: { value: { type: 'number', default: 1 } },
        model: { prop: 'value', event: 'change' },
        events: { change: { type: 'number' } }
      },
      services: ['sync'],
      requires: { props: { value: ['sync'] } }
    }
  } })
  assert.deepEqual(JSON.parse(runtime.generatePrompt({ format: 'mdc' })).components, {})
  assert.throws(() => runtime.generatePrompt({ format: 'other' as 'mdx' }), TypeError)
})

test('Map rejects malformed or oversized drawings and keeps a valid sibling map', () => {
  const runtime = createIntelligentMD({ components: { Map: { ...mapContract, component: 'map' } } })
  const point = { lat: 30, lng: 120 }
  const badMarkers = [
    [{ ...point, lng: 181 }], [{ ...point, lat: -91 }], [{ lat: 1 }], [{ ...point, color: 'url(x)' }],
    [{ ...point, label: 'x'.repeat(81) }], [{ ...point, html: 'markup' }], Array(51).fill(point)
  ]
  const badRoutes = [
    [{ points: [point] }], [{ points: [point, { lat: 91, lng: 0 }] }],
    [{ points: Array(129).fill(point) }], Array(9).fill({ points: [point, point] })
  ]
  const session = runtime.open({ documentId: 'invalid', format: 'mdx' })
  for (const markers of badMarkers) session.append('<Map zoom={9} markers={' + JSON.stringify(markers) + '} />\n\n')
  for (const routes of badRoutes) session.append('<Map zoom={9} routes={' + JSON.stringify(routes) + '} />\n\n')
  session.append('<Map zoom={9} />')
  session.finish()
  const { diagnostics, nodes } = session.getSnapshot()
  const count = badMarkers.length + badRoutes.length
  assert.deepEqual(diagnostics.map(d => d.code), Array(count).fill('INVALID_PROP'))
  assert.deepEqual(Object.values(nodes).map(node => node.props), [{ zoom: 9 }])
  session.dispose()
})
