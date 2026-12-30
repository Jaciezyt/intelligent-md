import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as rh } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createSSRApp, h as vh } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { IntelligentMarkdown as ReactMarkdown } from '@intelligent-md/react'
import { createIntelligentMD, definePreset, type Preset } from '@intelligent-md/runtime'
import { presetAstra } from '@intelligent-md/preset-astra'
import { parseCodeMeta, presetAstraCodeBlock, resolveAstraCodeLanguage } from '@intelligent-md/preset-astra/code-block'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import { ElementProgressBarView, ElementSwitchView, presetElementPlus } from '@intelligent-md/preset-element-plus'
import { createChartSkeleton, presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
import { presetElementPlusFunctionPlot } from '@intelligent-md/preset-element-plus/function-plot'
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { buildPromptMessages } from '../../playground/shared/prompt.ts'
import { createTag } from '../../playground/tag.ts'

test('official presets align only the contracts that they both register', () => {
  const astra = createIntelligentMD({ presets: [presetAstra()] })
  const element = createIntelligentMD({ presets: [presetElementPlus()] })
  const byName = new Map(element.contracts.map(contract => [contract.name, contract]))
  for (const contract of astra.contracts) {
    const other = byName.get(contract.name)
    if (other) assert.deepEqual(contract, other)
  }
  for (const format of ['mdx', 'mdc'] as const) {
    const options = { format, documentId: 'portable' }
    const code = format === 'mdx' ? 'CodeBlock' : 'code-block'
    const img = format === 'mdx' ? 'Image' : 'image'
    const a = JSON.parse(astra.generatePrompt(options)).components
    const e = JSON.parse(element.generatePrompt(options)).components
    assert.ok(a[code].props.code.required && e[img].props.src.required)
    assert.equal(a[img], undefined)
    assert.equal(e[code], undefined)
    for (const name of Object.keys(a)) {
      if (Object.hasOwn(e, name)) assert.deepEqual(a[name], e[name])
    }
  }
})

test('third-party presets control their own contract even for a name used by official presets', () => {
  const custom = definePreset(() => ({
    name: 'custom',
    layouts: false,
    components: {
      Slider: {
        component: 'custom-slider',
        contract: { content: 'none', props: { track: { type: 'string', required: true } } }
      }
    }
  } as const))
  const runtime = createIntelligentMD({ presets: [presetAstra(), custom()] })
  const { components } = JSON.parse(runtime.generatePrompt({ format: 'mdx' }))
  assert.deepEqual(components.Slider.props, { track: { type: 'string', required: true } })
  assert.equal(components.Slider.model, undefined)
  const session = runtime.open({ format: 'mdx', documentId: 'custom' })
  session.append('<Slider track="volume" />')
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  assert.deepEqual(Object.values(session.getSnapshot().nodes)[0].props, { track: 'volume' })
  session.dispose()
})

test('only registered adapters provide Markdown routes, respecting scope and host overrides', () => {
  assert.equal(presetElementPlus({ optional: true }).components?.CodeBlock, undefined)
  assert.equal(presetElementPlus().markdown?.code, undefined)
  assert.equal(presetAstra({ optional: true }).components?.Image, undefined)
  assert.equal(presetAstra().markdown?.img, undefined)
  assert.equal(presetElementPlus().markdown?.img, 'Image')
  assert.equal(presetElementPlus({ markdown: { img: false } }).markdown?.img, false)
  assert.ok(createMDCBlog({ presets: [presetElementPlus()] }).components.ProseImg)
  assert.equal(presetAstra().markdown?.code, 'CodeBlock')
  assert.equal(presetAstra({ prefix: 'Ui', include: ['CodeBlock'] }).markdown?.code, 'UiCodeBlock')
  assert.equal(presetAstra({ exclude: ['CodeBlock'] }).markdown?.code, undefined)
  assert.equal(presetAstra({ markdown: { code: false } }).markdown?.code, false)
  assert.ok(presetAstra({ markdown: false }).components?.CodeBlock)
  assert.equal(typeof presetAstraCodeBlock().markdown?.code, 'function')
  assert.deepEqual(parseCodeMeta('{3-1,2-999999999,9007199254740992-9007199254740994}', 4).highlightLines, [1, 2, 3, 4])
  assert.deepEqual(resolveAstraCodeLanguage('constructor'), { language: 'text', fallbackLabel: 'constructor' })

  const codeSession = createIntelligentMD({ presets: [presetAstra({ codeBlock: { showStatus: true } })] }).open({ format: 'mdx', documentId: 'code-stream' })
  codeSession.append('<CodeBlock code="const x = 1" ')
  codeSession.flush()
  assert.match(renderToStaticMarkup(rh(ReactMarkdown, { session: codeSession })), /data-state="streaming"/)
  codeSession.append('/>')
  codeSession.finish()
  assert.match(renderToStaticMarkup(rh(ReactMarkdown, { session: codeSession })), /data-state="complete"/)
  codeSession.dispose()
})

test('FunctionPlot is opt-in with matching contracts and streaming behavior', () => {
  assert.equal(presetAstra({ optional: true }).components?.FunctionPlot, undefined)
  assert.equal(presetElementPlus({ optional: true }).components?.FunctionPlot, undefined)
  const astra = presetAstraFunctionPlot({ prefix: 'Math' })
  const element = presetElementPlusFunctionPlot({ prefix: 'Math' })
  const a = astra.components!.MathFunctionPlot
  const e = element.components!.MathFunctionPlot
  assert.ok(a.contract && e.contract)
  assert.deepEqual(a.contract, e.contract)
  assert.deepEqual(a.preview, e.preview)
  for (const preset of [astra, element]) {
    const session = createIntelligentMD({ presets: [preset] }).open({ format: 'mdx', documentId: 'plot-stream' })
    session.append('<MathFunctionPlot xMin={-4} xMax={4} curves={[{"expression":"x^2')
    session.flush()
    const partial = Object.values(session.getSnapshot().nodes)[0]
    assert.equal(partial?.streaming, true)
    assert.deepEqual(partial?.props, { xMin: -4, xMax: 4 })
    session.append('"}]} />')
    session.finish()
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    const done = Object.values(session.getSnapshot().nodes)[0]
    assert.deepEqual(done?.props.curves, [{ expression: 'x^2' }])
    session.dispose()
  }
})

for (const format of ['mdx', 'mdc'] as const) {
  const tag = createTag(format)

  test(format + ' image hints reflect only the features in the active preset', () => {
    const assets = { keys: ['cover'], resolve: (key: string) => '/' + key + '.png' }
    function hints(preset: Preset) {
      const contract = createIntelligentMD({ presets: [preset] }).generatePrompt({ format })
      return buildPromptMessages(contract, [])[0].content.split('\n').slice(0, -1).join('\n')
    }
    assert.match(hints(presetAstra()), /Markdown image syntax/)
    assert.doesNotMatch(hints(presetElementPlus({ include: ['Image'] })), /ProgressBar|Meter|Select/)
    const prompt = hints(presetElementPlus())
    assert.match(prompt, /Element Plus/)
    assert.match(prompt, /Markdown image syntax/)
    assert.doesNotMatch(prompt, /Timeline|previewSrcList|VChartMap/)
    const keyed = hints(presetElementPlus({ images: assets }))
    assert.match(keyed, /supplied local keys/)
    assert.doesNotMatch(keyed, /previewSrcList/)
    assert.match(hints(presetElementPlus({ images: assets, optional: ['image'] })), /previewSrcList/)
  })

  test(format + ' Select waits for complete options and rejects malformed choices before binding', () => {
    const options = [{ label: '杭州', value: 'hz' }, { label: '上海', value: 'sh', disabled: true }]
    const doc = tag('Select', { label: '城市', bind: 'city', options })
    const split = doc.indexOf('上海')
    for (const preset of [presetAstra(), presetElementPlus()]) {
      const session = createIntelligentMD({ presets: [preset] }).open({ format, documentId: 'select' })
      session.append(doc.slice(0, split))
      session.flush()
      assert.deepEqual(session.getSnapshot().nodes, {})
      assert.deepEqual(session.getSnapshot().state, {})
      assert.deepEqual(session.getSnapshot().diagnostics, [])
      session.append(doc.slice(split))
      session.finish()
      const snapshot = session.getSnapshot()
      assert.deepEqual(snapshot.diagnostics, [])
      assert.deepEqual(snapshot.state, { city: '' })
      assert.deepEqual(Object.values(snapshot.nodes)[0].props, { label: '城市', value: '', options, disabled: false })
      session.dispose()
    }

    const runtime = createIntelligentMD({ presets: [presetAstra()] })
    for (const props of [{}, { options: [] }, { options: [{ value: 'hz' }] },
      { options: [{ label: '', value: 'hz' }] },
      { options: [{ label: '杭州', value: '' }] }, { options: [{ label: '上海', value: 1 }] }]) {
      const invalid = runtime.open({ format, documentId: 'invalid-select' })
      invalid.append(tag('Select', { bind: 'city', ...props }))
      invalid.finish()
      assert.deepEqual(invalid.getSnapshot().nodes, {})
      assert.deepEqual(invalid.getSnapshot().state, {})
      assert.equal(invalid.getSnapshot().diagnostics[0]?.code, 'INVALID_PROP')
      invalid.dispose()
    }
  })

  test(format + ' Element Plus exposes native tag styles through Badge only', () => {
    const runtime = createIntelligentMD({ presets: [presetElementPlus({ optional: true })] })
    const { components } = JSON.parse(runtime.generatePrompt({ format }))
    assert.equal(components[format === 'mdx' ? 'Tag' : 'tag'], undefined)
    assert.ok(components[format === 'mdx' ? 'Badge' : 'badge'].props.round)
    assert.equal(presetElementPlus().components!.Badge.contract.props.round, undefined)
    const session = runtime.open({ format, documentId: 'badge' })
    session.append(tag('Badge', { tone: 'warning', round: true, variant: 'outline' }, '注意'))
    session.finish()
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    assert.deepEqual(Object.values(session.getSnapshot().nodes)[0].props, { tone: 'warning', round: true, variant: 'outline' })
    session.dispose()
  })
}

test('Optional features compose independently before scoping components and Markdown routes', () => {
  const astra = presetAstra({ optional: false })
  assert.ok(astra.components?.Meter && astra.components.Toggle)
  assert.equal(astra.components.Card.contract.props.emphasis, undefined)
  assert.ok(presetAstra({ optional: ['nativeProps'] }).components?.Card.contract.props.emphasis)
  const element = presetElementPlus({ optional: ['statistic', 'timeline'] })
  assert.ok(element.components?.Statistic && element.components.Timeline && element.components.TimelineItem)
  assert.equal(element.markdown?.img, 'Image')
  assert.deepEqual(element.components.Slider.contract, astra.components.Slider.contract)
  assert.ok(presetElementPlus({ optional: ['nativeProps'] }).components?.Slider.contract.props.showInput)
  assert.equal(presetElementPlus().components?.Slider.contract.props.showInput, undefined)
})

test('Element Plus supports asset keys by default and gates only the viewer props behind image', () => {
  const assets = { keys: ['cover'], resolve: (key: string) => '/' + key + '.png' }
  const image = presetElementPlus({ images: assets }).components!.Image
  assert.equal(image.encode?.src('cover'), '/cover.png')
  assert.equal(image.encode?.previewSrcList, undefined)
  for (const key of ['previewSrcList', 'previewTeleported', 'initialIndex']) {
    assert.equal(image.contract.props[key], undefined)
    assert.ok(presetElementPlus({ optional: true }).components!.Image.contract.props[key])
  }
  const images = presetElementPlus({
    optional: ['image'],
    prefix: 'El',
    include: ['Image', 'Badge'],
    images: assets
  })
  assert.deepEqual(Object.keys(images.components!).sort(), ['ElBadge', 'ElImage'])
  assert.equal(images.components!.ElImage.encode?.src('cover'), '/cover.png')
  assert.deepEqual(images.components!.ElImage.encode?.previewSrcList(['cover']), ['/cover.png'])
  assert.equal(images.markdown?.img, 'ElImage')
  assert.equal(images.markdown?.hr, undefined)
  assert.equal(presetElementPlus({ optional: true, exclude: ['Image'] }).markdown?.img, undefined)
  assert.equal(presetElementPlus({ optional: ['image'], markdown: false }).markdown, undefined)
})

test('each optional group adds only its own components and true enables the full UI preset', () => {
  const defaults = Object.keys(presetElementPlus().components!)
  const extras = (components: object) => Object.keys(components).filter(name => !defaults.includes(name)).sort()
  const groups = {
    grid: ['Col', 'Row'],
    image: [],
    rate: ['Rate'],
    statistic: ['Statistic'],
    timeline: ['Timeline', 'TimelineItem'],
    nativeProps: []
  }
  for (const feature of Object.keys(groups) as (keyof typeof groups)[]) {
    assert.deepEqual(extras(presetElementPlus({ optional: [feature] }).components!), groups[feature])
  }
  assert.deepEqual(extras(presetElementPlus({ optional: true }).components!), Object.values(groups).flat().sort())
  assert.deepEqual(Object.keys(presetAstra({ optional: true }).components!), Object.keys(presetAstra().components!))
})

test('bar charts are an independent preset that accepts bounded data, optional unit and clean skeletons', async () => {
  const ui = presetElementPlus({ optional: true })
  assert.equal(ui.components?.VChartBar, undefined)
  const charts = presetElementPlusCharts({ prefix: 'Stats', loadingLabel: '图表加载中' })
  const runtime = createIntelligentMD({ presets: [ui, charts] })
  const chart = runtime.contracts.find(c => c.name === 'StatsVChartBar')!
  assert.equal(chart.props.data.required, true)
  assert.ok(chart.props.data.type === 'object')
  const { unit, labels, series } = chart.props.data.fields
  assert.equal(unit.required, undefined)
  assert.ok(labels.type === 'array' && labels.maxLength === 48)
  assert.ok(series.type === 'array' && series.maxLength === 8)
  assert.equal(chart.props.option, undefined)
  assert.equal(runtime.contracts.some(c => c.name === 'VChartMap'), false)

  const session = runtime.open({ format: 'mdx', documentId: 'bars-stream' })
  session.append('<StatsVChartBar data={{"labels":["A","B"],"series":[{"name":"S1"')
  session.flush()
  assert.deepEqual(session.getSnapshot().nodes, {})
  session.append(',"values":[1,2]}]}} ')
  session.flush()
  const partial = Object.values(session.getSnapshot().nodes)[0]
  assert.equal(partial?.streaming, true)
  session.append('/>')
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  assert.equal(Object.keys(session.getSnapshot().nodes).length, 1)
  session.dispose()

  const skelHtml = await renderToString(createSSRApp({
    render: () => vh(createChartSkeleton('图表加载中'), { option: { xAxis: {} }, autoresize: true })
  }))
  assert.match(skelHtml, /aria-label="图表加载中"/)
  assert.doesNotMatch(skelHtml, /autoresize|option=/)

  const switchHtml = await renderToString(createSSRApp({
    render: () => vh(ElementSwitchView, { disabled: true }, { default: () => '开启通知' })
  }))
  assert.match(switchHtml, /el-switch[^>]*is-disabled/)
  assert.doesNotMatch(switchHtml, /<label[^>]*disabled/)

  const circleHtml = await renderToString(createSSRApp({
    render: () => vh(ElementProgressBarView, { label: '完成度', value: 40, variant: 'circle' })
  }))
  assert.match(circleHtml, /role="progressbar"[^>]*aria-label="完成度"/)
})
