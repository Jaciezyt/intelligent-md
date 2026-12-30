import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import { mapContract, placeInput, point } from '@intelligent-md/map/contract'
import { functionPlotContract } from '@intelligent-md/function-plot/contract'
import { parse } from '@intelligent-md/parser'
import { resolveEndpoint, validateByok } from '../../playground/shared/byok.ts'
import { buildPromptMessages, libraryFor } from '../../playground/shared/prompt.ts'
import { streamText } from '../../playground/shared/stream.ts'

async function decode(source: string) {
  const body = new ReadableStream<Uint8Array>({ start(controller) {
    for (const byte of new TextEncoder().encode(source)) controller.enqueue(Uint8Array.of(byte))
    controller.close()
  } })
  let result = ''
  for await (const text of streamText(body)) result += text
  return result
}

test('SSE over arbitrary UTF-8 splits, role-only and usage events, comments and CRLF', async () => {
  const raw = ': keepalive\r\n\r\ndata: {"choices":[{"delta":{"role":"assistant"}}]}\r\n\r\n'
    + 'data: {"choices":\r\ndata: [{"delta":{"content":"你好 🌍"}}]}\r\n\r\n'
  assert.equal(await decode(raw + 'data: {"choices":[]}\n\ndata: [DONE]'), '你好 🌍')
  assert.equal(await decode(raw + 'data: {"choices":[{"finish_reason":"stop"}]}\n\n'), '你好 🌍')
  for (const bad of ['', 'data: {', 'data: {"error":{}}', 'data: {"choices":[{"finish_reason":"length"}]}']) {
    await assert.rejects(decode(raw + bad))
  }
  await assert.rejects(decode('data: [DONE]\n\n'))
})

test('BYOK endpoint validation allows HTTPS and loopback HTTP only', () => {
  assert.equal(resolveEndpoint('https://api.openai.com/v1'), 'https://api.openai.com/v1/chat/completions')
  assert.equal(resolveEndpoint('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1/chat/completions')
  assert.equal(resolveEndpoint('http://127.0.0.1:11434/v1/'), 'http://127.0.0.1:11434/v1/chat/completions')
  assert.equal(resolveEndpoint('http://example.com/v1'), undefined)
  assert.equal(resolveEndpoint('https://user:pass@api.openai.com/v1'), undefined)
  assert.equal(resolveEndpoint('https://api.openai.com/v1?x=1'), undefined)
  assert.equal(validateByok({ baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', apiKey: '' }), undefined)
  assert.ok(validateByok({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '' }))
  assert.ok(validateByok({ baseUrl: 'https://api.openai.com/v1', model: '', apiKey: 'sk-1' }))
})

test('shared prompt builder identifies each UI library catalog and attaches expressionSyntax', () => {
  const astraContract = JSON.stringify({
    format: 'mdx',
    components: { NumberField: { content: 'none', props: {} }, FunctionPlot: { content: 'none', props: {} } }
  })
  const [astraSystem] = buildPromptMessages(astraContract, [{ role: 'user', content: '画二次函数' }])
  assert.match(astraSystem.content, /AstraFoundry preset components only/)
  const astraSchema = JSON.parse(astraSystem.content.split('\n').at(-1)!)
  assert.ok(astraSchema.components.FunctionPlot.expressionSyntax.unary.includes('sin'))

  const elementContract = JSON.stringify({
    format: 'mdx',
    components: { Timeline: { content: 'blocks', props: {} }, FunctionPlot: { content: 'none', props: {} } }
  })
  const [elementSystem] = buildPromptMessages(elementContract, [{ role: 'user', content: '画二次函数' }])
  assert.match(elementSystem.content, /Element Plus preset components directly/)
  assert.ok(JSON.parse(elementSystem.content.split('\n').at(-1)!).components.FunctionPlot.expressionSyntax.unary.includes('sin'))

  assert.equal(libraryFor({ NumberField: {}, Timeline: {} }), 'element')
  assert.equal(libraryFor({ 'number-field': {}, 'function-plot': {} }), 'astra')
  assert.equal(libraryFor({ CodeBlock: {}, Image: {} }), 'astra')
  assert.equal(libraryFor({ Image: {} }), 'element')
})

const metricsContract = {
  contract: {
    content: 'none',
    props: {
      title: { type: 'string' },
      metrics: {
        type: 'array',
        required: true,
        items: {
          type: 'object',
          fields: {
            label: { type: 'string', required: true },
            value: { type: 'string', required: true }
          }
        }
      }
    }
  }
} as const

const components = {
  MetricCard: { ...metricsContract, component: {} },
  FunctionPlot: { ...functionPlotContract, component: {} },
  Card: {},
  Slider: {},
  Button: {},
  Map: { ...mapContract, component: {} }
}

test('display recovery repairs TeX only in delimited fields and preserves source ranges', () => {
  const runtime = createIntelligentMD({ components })
  const source = String.raw`<MetricCard title="图中 \(x^2\)"
    metrics={[{"label":"$\Delta>0$","value":"$\frac{1}{2}\neq \beta$"},
              {"label":"$\\Delta=0$","value":"\\(\\xi\\)"},
              {"label":"$x\times y$","value":"line\n2"}]} />`
  const input = { source, catalog: runtime.contracts, format: 'mdx', final: true } as const
  assert.equal(parse(input).diagnostics[0].code, 'INVALID_LITERAL')
  const { tree, diagnostics, ranges } = parse({ ...input, recoverDisplayProps: true })
  const [node] = tree.children
  assert.ok(node.type === 'component')
  assert.equal(node.props.title, '图中 $x^2$')
  assert.deepEqual(node.props.metrics, [
    { label: '$\\Delta>0$', value: '$\\frac{1}{2}\\neq \\beta$' },
    { label: '$\\Delta=0$', value: '$\\xi$' },
    { label: '$x\\times y$', value: 'line\n2' }
  ])
  assert.equal(diagnostics.length, 2)
  for (const d of diagnostics) assert.ok(d.code === 'RECOVERED_PROP' && d.severity === 'warning' && d.recovery === 'keep')
  const range = ranges.get('root.children[0].props.metrics')!
  assert.deepEqual(diagnostics[1].range, range)
  assert.ok(source.slice(range.start, range.end).includes('"$\\Delta>0$"'))
  const correct = '<MetricCard title="$\\Delta$" metrics={' + JSON.stringify(node.props.metrics) + '} />'
  assert.deepEqual(parse({ ...input, source: correct, recoverDisplayProps: true }).diagnostics, [])
})

test('MDC display recovery keeps typed props local and rejects expressions or malformed data', () => {
  const runtime = createIntelligentMD({ components })
  const run = (source: string, recoverDisplayProps = true) => parse({
    source,
    format: 'mdc',
    catalog: runtime.contracts,
    final: true,
    recoverDisplayProps
  })
  const source = String.raw`::function-plot{:title="比较 $\\sin x$" xMin=-6.5 xMax="6.5" curves='[{"expression":"sin(x)","label":"$\\sin x$"}]'}
::`
  assert.equal(run(source, false).tree.children[0].type, 'text')
  const { tree, diagnostics } = run(source)
  const [node] = tree.children
  assert.ok(node.type === 'component')
  assert.deepEqual(node.props, { title: '比较 $\\sin x$', xMin: -6.5, xMax: 6.5, curves: [{ expression: 'sin(x)', label: '$\\sin x$' }] })
  assert.equal(diagnostics.length, 4)
  assert.ok(diagnostics.every(d => d.code === 'RECOVERED_PROP'))
  for (const invalid of [
    source.replace('"expression":', 'expression:'),
    source.replace('"sin(x)"', 'sin(x)'), source.replace('"sin(x)"', '3'),
    '::slider{min=3}\n::', '::map{zoom=4}\n::', '::function-plot{id=plot}\n::'
  ]) {
    const failed = run(invalid + '\n\n## 后文')
    assert.deepEqual(failed.tree.children.map(n => n.type), ['text', 'heading'])
    assert.ok(failed.diagnostics.some(d => d.severity === 'error'))
  }
  const badAction = run('::button{action="a.flyTo" args=\'{"place":"西湖"}\'}\n去西湖\n::')
  const [button] = badAction.tree.children
  assert.ok(button.type === 'component' && !button.action && !button.args)
  assert.equal(badAction.diagnostics[0].code, 'INVALID_ACTION')
})

test('a host can register custom library contracts, filter services and hot-swap implementations', () => {
  const imageInput = { type: 'string' } as const
  const imageOutput = { type: 'object', fields: { src: { type: 'string', required: true }, alt: { type: 'string' } } } as const
  const library = {
    FunctionPlot: { ...functionPlotContract, component: 'custom-plot' },
    PhotoCard: {
      contract: { content: 'none', props: { image: { type: 'enum', values: ['cover'], required: true } } },
      services: ['media.resolve'],
      requires: { props: { image: ['media.resolve'] } },
      component: 'custom-photo'
    },
    Map: { ...mapContract, component: 'custom-map', events: { zoomChange: 'update:scale' } },
    Weather: { contract: { content: 'none', props: { city: { type: 'string', required: true } } }, component: 'weather-card' }
  } satisfies Record<string, Registration>
  const runtime = createIntelligentMD({
    layouts: false,
    components: library,
    services: {
      'media.resolve': { input: imageInput, output: imageOutput, run: () => ({ src: '/cover.jpg', alt: '封面' }) },
      geocode: { input: placeInput, output: point, run: () => ({ lat: 30, lng: 120 }) }
    },
    authorize: (_service, _component, documentId) => documentId === 'allowed'
  })
  const prompt = (documentId: string) => runtime.generatePrompt({ format: 'mdx', documentId })
  const available = JSON.parse(prompt('allowed')).components
  assert.deepEqual(Object.keys(available), ['FunctionPlot', 'Map', 'PhotoCard', 'Weather'])
  assert.deepEqual(available.PhotoCard.props.image.values, ['cover'])
  assert.ok(available.Map.actions.flyTo && available.FunctionPlot.props.curves && available.Weather.props.city)
  assert.doesNotMatch(prompt('allowed'), /custom-|weather-card|update:scale|geocode|media\.resolve|cover\.jpg/)
  const denied = JSON.parse(prompt('denied')).components
  assert.equal(denied.PhotoCard, undefined)
  assert.equal(denied.Map.props.place, undefined)
  assert.deepEqual(Object.keys(denied.Map.actions), ['fitBounds'])
  assert.equal(runtime.contracts.find(c => c.name === 'FunctionPlot')?.preview, true)
  assert.equal(runtime.contracts.find(c => c.name === 'PhotoCard')?.preview, undefined)
  assert.equal(runtime.contracts.find(c => c.name === 'Map')?.preview, undefined)

  const session = runtime.open({ format: 'mdx', documentId: 'allowed', initialState: { zoom: 11 } })
  session.append('<Map place="杭州" bind="zoom" />\n\n<Weather city="杭州" />')
  session.finish()
  const before = session.getSnapshot()
  runtime.replaceComponents({
    ...library,
    Map: { ...library.Map, component: 'swapped-map' },
    Weather: { ...library.Weather, component: 'swapped-weather' }
  })
  assert.deepEqual(session.getSnapshot().tree, before.tree)
  assert.deepEqual(session.getSnapshot().state, before.state)
  assert.equal(session.binding('Map').component, 'swapped-map')
  assert.equal(session.binding('Weather').component, 'swapped-weather')
  session.dispose()
})
