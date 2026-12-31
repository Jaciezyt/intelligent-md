import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { evaluate } from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { createTag } from '../../playground/tag.ts'

const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost/' })
Object.assign(dom.window, {
  matchMedia: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false
  })
})
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  HTMLImageElement: dom.window.HTMLImageElement,
  SVGElement: dom.window.SVGElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  matchMedia: dom.window.matchMedia,
  requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  ResizeObserver: class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
  IS_REACT_ACT_ENVIRONMENT: true
})
after(() => dom.window.close())

const React = await import('react')
const jsxRuntime = await import('react/jsx-runtime')
const { act, createElement: h } = React
const { createRoot } = await import('react-dom/client')
const { renderToStaticMarkup } = await import('react-dom/server')
const { IntelligentMarkdown } = await import('@intelligent-md/react')
const { createMDXBlog } = await import('@intelligent-md/react/blog')
const { presetFunctionPlot } = await import('@intelligent-md/function-plot/react')
const { presetAstra } = await import('@intelligent-md/preset-astra')
const { presetElementPlus } = await import('@intelligent-md/preset-element-plus')
const { presetAntDesign } = await import('@intelligent-md/preset-ant-design')

test('presetAntDesign aligns shared contracts with official presets and scopes options cleanly', () => {
  const antd = createIntelligentMD({ presets: [presetAntDesign()] })
  const element = createIntelligentMD({ presets: [presetElementPlus()] })
  const astra = createIntelligentMD({ presets: [presetAstra({ exclude: ['CodeBlock'] })] })
  assert.equal(antd.contracts.length, 15)
  for (const format of ['mdx', 'mdc'] as const) {
    const antdSchema = JSON.parse(antd.generatePrompt({ format })).components
    const elSchema = JSON.parse(element.generatePrompt({ format })).components
    const astraSchema = JSON.parse(astra.generatePrompt({ format })).components
    assert.deepEqual(antdSchema, elSchema)
    for (const name of Object.keys(astraSchema)) assert.deepEqual(antdSchema[name], astraSchema[name])
  }

  const base = presetAntDesign()
  assert.equal(base.layouts, false)
  assert.equal(base.components!.Slider.skeleton, undefined)
  assert.equal(base.components!.Button.contract.props.danger, undefined)
  assert.equal(base.markdown?.hr, 'Divider')
  assert.equal(base.markdown?.img, 'Image')
  assert.ok(base.markdown?.table && base.markdown.checkbox)
  assert.equal(presetAntDesign({ markdown: false }).markdown, undefined)
  assert.equal(presetAntDesign({ markdown: { img: false, table: false } }).markdown?.img, false)
  assert.equal(presetAntDesign({ exclude: ['Divider', 'Image'] }).markdown?.hr, undefined)
  assert.equal(presetAntDesign({ exclude: ['Divider', 'Image'] }).markdown?.img, undefined)

  const scoped = presetAntDesign({
    prefix: 'Ant',
    include: ['Button', 'Divider', 'Slider', 'Image'],
    optional: ['nativeProps', 'image'],
    layouts: true,
    dialects: { githubAlerts: true },
    skeletons: true,
    table: 'styled'
  })
  assert.deepEqual(Object.keys(scoped.components!).sort(), ['AntButton', 'AntDivider', 'AntImage', 'AntSlider'])
  assert.equal(scoped.markdown?.hr, 'AntDivider')
  assert.equal(scoped.markdown?.img, 'AntImage')
  assert.equal(scoped.layouts, true)
  assert.deepEqual(scoped.dialects, { githubAlerts: true })
  assert.ok(scoped.components!.AntSlider.skeleton)
  assert.ok(scoped.components!.AntButton.contract.props.danger)
  assert.ok(scoped.components!.AntImage.contract.props.previewSrcList)
})

test('presetAntDesign gates optional groups and asset keys independently', () => {
  const defaults = Object.keys(presetAntDesign().components!)
  const extras = (components: object) => Object.keys(components).filter(name => !defaults.includes(name)).sort()
  const groups = {
    image: [],
    rate: ['Rate'],
    statistic: ['Statistic'],
    timeline: ['Timeline', 'TimelineItem'],
    nativeProps: []
  }
  for (const feature of Object.keys(groups) as (keyof typeof groups)[]) {
    assert.deepEqual(extras(presetAntDesign({ optional: [feature] }).components!), groups[feature])
  }
  assert.deepEqual(extras(presetAntDesign({ optional: true }).components!), Object.values(groups).flat().sort())

  const assets = { keys: ['cover', 'plan'], resolve: (key: string) => '/assets/' + key + '.png' }
  const image = presetAntDesign({ images: assets }).components!.Image
  assert.equal(image.encode?.src('cover'), '/assets/cover.png')
  assert.equal(image.encode?.previewSrcList, undefined)
  assert.equal(image.contract.props.previewSrcList, undefined)

  const withViewer = presetAntDesign({ images: assets, optional: ['image'] }).components!.Image
  assert.deepEqual(withViewer.encode?.previewSrcList(['cover', 'plan']), ['/assets/cover.png', '/assets/plan.png'])
  assert.ok(withViewer.contract.props.preview && withViewer.contract.props.initialIndex)
})

test('presetAntDesign waits for complete Select options and shows custom skeletons while streaming', () => {
  const runtime = createIntelligentMD({
    presets: [presetAntDesign({ skeletons: true, labels: { loadingInput: '加载输入中' } })]
  })
  const tag = createTag('mdx')
  const options = [{ label: '杭州', value: 'hz' }]
  const source = tag('Select', { label: '城市', bind: 'city', options })
  const split = source.indexOf('杭州')
  const session = runtime.open({ format: 'mdx', documentId: 'antd-stream' })
  session.append(source.slice(0, split))
  session.flush()
  assert.deepEqual(session.getSnapshot().nodes, {})
  assert.deepEqual(session.getSnapshot().state, {})
  const pendingHtml = renderToStaticMarkup(h(IntelligentMarkdown, { session }))
  assert.match(pendingHtml, /data-imd-pending=""/)
  assert.match(pendingHtml, /aria-label="加载输入中"/)
  session.append(source.slice(split))
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  assert.deepEqual(session.getSnapshot().state, { city: '' })
  session.dispose()
})

const fullDoc = [
  '![封面](/cover.png "封面图片")',
  '',
  '---',
  '',
  '| 指标 | 数值 | 说明 |',
  '| :--- | ---: | :--- |',
  '| **延迟** | `12ms` | 流式首帧 |',
  '',
  '<Card title="进度控制" variant="outlined" size="medium">',
  '',
  '<Badge tone="success" variant="outline">已同步</Badge>',
  '',
  '<Alert title="提示" tone="info">同步进度</Alert>',
  '',
  '<Button variant="primary" danger={true}>提交</Button>',
  '',
  '<ProgressBar label="完成度" bind="progress" value={65} />',
  '',
  '<Meter label="已用额度" bind="progress" />',
  '',
  '<Slider label="完成度" bind="progress" min={0} max={100} />',
  '',
  '<NumberField label="微调" bind="progress" step={5} />',
  '',
  '<TextField label="备注" placeholder="输入" multiline={true} bind="note" />',
  '',
  '<Checkbox bind="notify" checked={true}>任务已完成</Checkbox>',
  '',
  '<Switch bind="notify">开启通知</Switch>',
  '',
  '<Toggle bind="notify">通知</Toggle>',
  '',
  '<Statistic title="吞吐量" value={1280} suffix="req/s" tone="success" />',
  '',
  '<Rate label="评分" value={4} showScore={true} />',
  '',
  '<Timeline>',
  '',
  '<TimelineItem timestamp="09:00" tone="success" hollow={true}>启动服务</TimelineItem>',
  '',
  '<TimelineItem timestamp="09:15" tone="primary">完成校验</TimelineItem>',
  '',
  '</Timeline>',
  '',
  '- [x] 已完成任务',
  '- [ ] 待办任务',
  '',
  '</Card>'
].join('\n')

test('presetAntDesign renders real Ant Design v6 controls without deprecation warnings', t => {
  const warnings: string[] = []
  const origWarn = console.warn
  const origError = console.error
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
  }
  console.error = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
  }
  t.after(() => {
    console.warn = origWarn
    console.error = origError
  })

  const runtime = createIntelligentMD({
    presets: [presetAntDesign({ optional: true })]
  })
  const session = runtime.open({ format: 'mdx', documentId: 'antd-dom' })
  session.append(fullDoc)
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    session.dispose()
    host.remove()
  })

  act(() => root.render(h(IntelligentMarkdown, { session })))
  assert.ok(host.querySelector('.ant-card'))
  assert.ok(host.querySelector('.ant-tag-success'))
  assert.ok(host.querySelector('.ant-alert-info'))
  assert.ok(host.querySelector('.ant-btn-primary.ant-btn-dangerous'))
  assert.ok(host.querySelector('.ant-image img[src="/cover.png"][alt="封面"]'))
  assert.ok(host.querySelector('.ant-divider'))
  assert.ok(host.querySelector('.ant-progress[role="progressbar"][aria-label="完成度"]'))
  assert.equal(host.querySelector('.ant-progress[role="meter"][aria-label="已用额度"]')?.getAttribute('aria-valuenow'), '65')
  assert.equal(host.querySelector<HTMLInputElement>('.ant-input-number input[aria-label="微调"]')?.value, '65')
  assert.ok(host.querySelector('textarea[aria-label="备注"]'))
  assert.ok(host.querySelector('.ant-statistic'))
  assert.equal(host.querySelector('.imd-antd-rate-score')?.textContent, '4')
  assert.equal(host.querySelectorAll('.imd-antd-timeline-item').length, 2)
  assert.ok(host.querySelector('.imd-antd-timeline-item[data-hollow][data-tone="success"]'))
  assert.ok(host.querySelector('.ant-table'))
  assert.equal(host.querySelector('.ant-table strong')?.textContent, '延迟')
  assert.equal(host.querySelector('.ant-table code')?.textContent, '12ms')
  assert.ok(host.querySelector('li[data-task-list-item] .imd-antd-task-checkbox'))

  const toggle = host.querySelector<HTMLButtonElement>('button[aria-pressed]')!
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')
  act(() => toggle.click())
  assert.equal(session.getSnapshot().state.notify, false)
  assert.equal(host.querySelector('[role="switch"]')?.getAttribute('aria-checked'), 'false')
  act(() => host.querySelector<HTMLElement>('[role="switch"]')!.click())
  assert.equal(session.getSnapshot().state.notify, true)
  assert.equal(toggle.getAttribute('aria-pressed'), 'true')

  const deprecations = warnings.filter(msg => /deprecated|Warning:/i.test(msg))
  assert.deepEqual(deprecations, [])
})

test('presetAntDesign supports styled tables, FunctionPlot kit and createMDXBlog', async t => {
  const styledSession = createIntelligentMD({ presets: [presetAntDesign({ table: 'styled' })] })
    .open({ format: 'mdx', documentId: 'antd-styled-table' })
  styledSession.append('| A | B |\n| :--- | ---: |\n| **x** | `2` |')
  styledSession.finish()
  const styledHtml = renderToStaticMarkup(h(IntelligentMarkdown, { session: styledSession }))
  assert.match(styledHtml, /class="imd-antd-table"/)
  assert.doesNotMatch(styledHtml, /ant-table/)
  styledSession.dispose()

  const plotSession = createIntelligentMD({
    presets: [presetAntDesign({ exclude: ['Slider', 'NumberField', 'Button'] }), presetFunctionPlot()]
  }).open({ format: 'mdx', documentId: 'antd-plot' })
  plotSession.append('<FunctionPlot xMin={-2} xMax={2} curves={[{"expression":"a*x"}]} parameters={[{"name":"a","min":0,"max":2,"value":1}]} />')
  plotSession.finish()
  const plotHtml = renderToStaticMarkup(h(IntelligentMarkdown, { session: plotSession }))
  assert.match(plotHtml, /if-param/)
  assert.match(plotHtml, /Parameter a/)
  plotSession.dispose()

  const runtime = createIntelligentMD({ presets: [presetAntDesign({ optional: true })] })
  const session = runtime.open({ format: 'mdx', documentId: 'antd-blog-source' })
  session.append(fullDoc)
  session.finish()
  const exportedMdx = session.export({ format: 'mdx', mode: 'interactive' })
  session.dispose()

  const { default: Post } = await evaluate(exportedMdx, { ...jsxRuntime, remarkPlugins: [remarkGfm] })
  const blog = createMDXBlog({ presets: [presetAntDesign({ optional: true })] })
  assert.ok(blog.components.table && blog.components.hr && blog.components.img && blog.components.input)
  const blogHost = document.createElement('div')
  document.body.append(blogHost)
  const blogRoot = createRoot(blogHost)
  t.after(() => {
    act(() => blogRoot.unmount())
    blogHost.remove()
  })
  act(() => blogRoot.render(h(blog.Provider, null, h(Post, { components: blog.components }))))
  assert.ok(blogHost.querySelector('.ant-table'))
  assert.equal(blogHost.querySelector('.ant-table strong')?.textContent, '延迟')
  assert.ok(blogHost.querySelector('.imd-antd-task-checkbox'))
})
