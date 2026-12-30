import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as rh } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createSSRApp, h as vh } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { IntelligentMarkdown as ReactMarkdown } from '@intelligent-md/react'
import { IntelligentMarkdown as VueMarkdown } from '@intelligent-md/vue'
import { createIntelligentMD, definePreset, type Preset } from '@intelligent-md/runtime'
import { presetFunctionPlot as presetVueFunctionPlot } from '@intelligent-md/function-plot'
import { presetFunctionPlot as presetReactFunctionPlot } from '@intelligent-md/function-plot/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import { parseCodeMeta, presetAstraCodeBlock, resolveAstraCodeLanguage } from '@intelligent-md/preset-astra/code-block'
import { ElementProgressBarView, ElementSwitchView, presetElementPlus } from '@intelligent-md/preset-element-plus'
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

test('FunctionPlot kit preset works across React/Vue presets and errors when required host controls are missing', async () => {
  assert.equal(presetAstra({ optional: true }).components?.FunctionPlot, undefined)
  assert.equal(presetElementPlus({ optional: true }).components?.FunctionPlot, undefined)
  assert.throws(() => presetReactFunctionPlot({ components: { Slider: { component: null } } }), /Slider/)
  assert.throws(() => presetVueFunctionPlot({ components: { Slider: { component: null } } }), /Slider/)
  const reactPlot = presetReactFunctionPlot({ prefix: 'Math' })
  const vuePlot = presetVueFunctionPlot({ prefix: 'Math' })
  const a = reactPlot.components!.MathFunctionPlot
  const e = vuePlot.components!.MathFunctionPlot
  assert.ok(a.contract && e.contract)
  assert.deepEqual(a.contract, e.contract)
  assert.deepEqual(a.preview, e.preview)
  for (const preset of [reactPlot, vuePlot]) {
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

  // Missing required host controls (Slider/Button/Text) must fail loudly.
  const plotDoc = '<FunctionPlot xMin={-2} xMax={2} curves={[{"expression":"a*x"}]} parameters={[{"name":"a","min":0,"max":2,"value":1}]} />'
  const missingReact = createIntelligentMD({ presets: [presetReactFunctionPlot()] }).open({ format: 'mdx', documentId: 'no-slider-react' })
  missingReact.append(plotDoc)
  missingReact.finish()
  assert.throws(() => renderToStaticMarkup(rh(ReactMarkdown, { session: missingReact })), /Missing view component: Slider/)
  missingReact.dispose()

  const missingButtonReact = createIntelligentMD({
    presets: [presetReactFunctionPlot()],
    components: { Slider: 'input' }
  }).open({ format: 'mdx', documentId: 'no-button-react' })
  missingButtonReact.append(plotDoc)
  missingButtonReact.finish()
  assert.throws(() => renderToStaticMarkup(rh(ReactMarkdown, { session: missingButtonReact })), /Missing view component: Button/)
  missingButtonReact.dispose()

  const missingVue = createIntelligentMD({ presets: [presetVueFunctionPlot()] }).open({ format: 'mdx', documentId: 'no-slider-vue' })
  missingVue.append(plotDoc)
  missingVue.finish()
  const missingVueHtml = await renderToString(createSSRApp({ render: () => vh(VueMarkdown, { session: missingVue }) }))
  assert.doesNotMatch(missingVueHtml, /imd-function/)
  assert.deepEqual(missingVue.getSnapshot().diagnostics.map(d => d.code), ['RENDER_FAILED'])
  missingVue.dispose()

  // Excluding Slider/Button/NumberField from the public contract still works via preset.ui.
  const scopedReact = createIntelligentMD({
    presets: [presetAstra({ exclude: ['Slider', 'Button', 'NumberField'] }), presetReactFunctionPlot()]
  }).open({ format: 'mdx', documentId: 'scoped-plot-react' })
  scopedReact.append(plotDoc)
  scopedReact.finish()
  const reactHtml = renderToStaticMarkup(rh(ReactMarkdown, { session: scopedReact }))
  assert.match(reactHtml, /if-param/)
  assert.match(reactHtml, /Parameter a/)
  scopedReact.dispose()

  const scopedVue = createIntelligentMD({
    presets: [presetElementPlus({ exclude: ['Slider', 'Button', 'NumberField'] }), presetVueFunctionPlot()]
  }).open({ format: 'mdx', documentId: 'scoped-plot-vue' })
  scopedVue.append(plotDoc)
  scopedVue.finish()
  const vueHtml = await renderToString(createSSRApp({ render: () => vh(VueMarkdown, { session: scopedVue }) }))
  assert.match(vueHtml, /if-param/)
  assert.match(vueHtml, /Parameter a/)
  scopedVue.dispose()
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
    image: [],
    rate: ['Rate'],
    statistic: ['Statistic'],
    timeline: ['Timeline', 'TimelineItem'],
    nativeProps: []
  }
  for (const feature of Object.keys(groups) as (keyof typeof groups)[]) {
    assert.deepEqual(extras(presetElementPlus({ optional: [feature] }).components!), groups[feature])
  }
  const full = presetElementPlus({ optional: true }).components!
  assert.deepEqual(extras(full), Object.values(groups).flat().sort())
  assert.equal(full.Row, undefined)
  assert.equal(full.Col, undefined)
  assert.equal(full.VChartBar, undefined)
  assert.deepEqual(Object.keys(presetAstra({ optional: true }).components!), Object.keys(presetAstra().components!))
})

test('Element Plus wrappers forward disabled and aria-label cleanly', async () => {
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
