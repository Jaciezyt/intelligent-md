import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { evaluate } from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'
import { createIntelligentMD } from '@intelligent-md/runtime'

const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost/' })
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  SVGElement: dom.window.SVGElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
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
const { IntelligentMarkdown: ReactMarkdown } = await import('@intelligent-md/react')
const { createMDXBlog } = await import('@intelligent-md/react/blog')
const { presetAstra } = await import('@intelligent-md/preset-astra')
const { presetAstraFunctionPlot } = await import('@intelligent-md/preset-astra/function-plot')

const Vue = await import('vue')
const { IntelligentMarkdown: VueMarkdown } = await import('@intelligent-md/vue')
const { createMDCBlog } = await import('@intelligent-md/vue/blog')
const { presetElementPlus } = await import('@intelligent-md/preset-element-plus')
const { presetReka } = await import('@intelligent-md/preset-reka')

const portableDoc = [
  '## 跨 UI 预设通用文档',
  '',
  '---',
  '',
  '| 指标 | 数值 | 说明 |',
  '| :--- | ---: | :--- |',
  '| **延迟** | `12ms` | 流式首帧 |',
  '| **状态** | `ok` | 跨库一致 |',
  '',
  '<Card title="进度控制">',
  '',
  '<ProgressBar label="完成度" bind="progress" value={65} />',
  '',
  '<Slider label="完成度" bind="progress" min={0} max={100} />',
  '',
  '<Checkbox checked={true}>任务已完成</Checkbox>',
  '',
  '<Switch checked={true}>开启通知</Switch>',
  '',
  '- [x] 已完成任务',
  '- [ ] 待办任务',
  '',
  '</Card>'
].join('\n')

test('presetAstra renders official AstraFoundry Table suite, unified controls and works in createMDXBlog', async t => {
  const runtime = createIntelligentMD({
    presets: [presetAstra(), presetAstraFunctionPlot()]
  })
  const session = runtime.open({ format: 'mdx', documentId: 'astra-preset' })
  session.append(portableDoc + '\n\n<TextField label="备注" placeholder="输入" multiline={true} />')
  session.finish()

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    session.dispose()
    host.remove()
  })

  act(() => root.render(h(ReactMarkdown, { session })))
  // Official @astrafoundry/design Table suite: Card wrapper + TableHeader + TableBody + TableRow + TableHead/Cell
  assert.ok(host.querySelector('.imd-astra-table-card table'))
  assert.ok(host.querySelector('thead')?.className.includes('material-groove-b'))
  assert.ok(host.querySelector('tbody tr')?.className.includes('group/row'))
  const heads = [...host.querySelectorAll('thead th')]
  assert.equal(heads.length, 3)
  assert.ok(heads[1].className.includes('text-right'))
  assert.ok(host.querySelector('tbody td strong')?.textContent === '延迟')
  assert.ok(host.querySelector('tbody td code')?.textContent === '12ms')
  assert.ok(host.querySelector('textarea[aria-label="备注"]'))
  assert.ok(host.querySelector('.imd-astra-card'))
  assert.ok(host.querySelector('li[data-task-list-item] > p > .imd-astra-task-checkbox[aria-checked="true"]'))
  assert.ok(host.querySelector('li[data-task-list-item] > p > .imd-astra-task-checkbox[aria-checked="false"]'))

  // Real @mdx-js/mdx evaluation with createMDXBlog({ presets: [presetAstra()] })
  const exportedMdx = session.export({ format: 'mdx', mode: 'interactive' })
  const { default: Post } = await evaluate(exportedMdx, { ...jsxRuntime, remarkPlugins: [remarkGfm] })
  const blog = createMDXBlog({ presets: [presetAstra()] })
  assert.ok(blog.components.table && blog.components.thead && blog.components.tbody && blog.components.tr && blog.components.th && blog.components.td && blog.components.input)

  const blogHost = document.createElement('div')
  document.body.append(blogHost)
  const blogRoot = createRoot(blogHost)
  t.after(() => {
    act(() => blogRoot.unmount())
    blogHost.remove()
  })
  act(() => blogRoot.render(h(blog.Provider, null, h(Post, { components: blog.components }))))
  assert.ok(blogHost.querySelector('.imd-astra-table-card table'))
  assert.ok(blogHost.querySelector('tbody tr')?.className.includes('group/row'))
  assert.ok(blogHost.querySelectorAll('thead th')[1]?.className.includes('text-right'))
  assert.equal(blogHost.querySelector('tbody td strong')?.textContent, '延迟')
  assert.ok(blogHost.querySelector('.imd-astra-task-checkbox[aria-checked="true"]'))
  assert.ok(blogHost.querySelector('.imd-astra-task-checkbox[aria-checked="false"]'))

  // Opt-out checkbox route falls back cleanly to native <input type="checkbox">
  const nativeCbRuntime = createIntelligentMD({ presets: [presetAstra({ markdown: { checkbox: false } })] })
  const nativeCbSession = nativeCbRuntime.open({ format: 'mdx', documentId: 'astra-native-cb' })
  nativeCbSession.append('- [x] Native')
  nativeCbSession.finish()
  const nativeCbHost = document.createElement('div')
  document.body.append(nativeCbHost)
  const nativeCbRoot = createRoot(nativeCbHost)
  t.after(() => {
    act(() => nativeCbRoot.unmount())
    nativeCbSession.dispose()
    nativeCbHost.remove()
  })
  act(() => nativeCbRoot.render(h(ReactMarkdown, { session: nativeCbSession })))
  assert.equal(nativeCbHost.querySelector('.imd-astra-task-checkbox'), null)
  assert.equal((nativeCbHost.querySelector('li[data-task-list-item] > p > input[type="checkbox"]') as HTMLInputElement)?.checked, true)

  // Prefixed preset keeps every contract explicit and rewrites markdown.hr cleanly.
  const prefixed = createIntelligentMD({ presets: [presetAstra({ prefix: 'Astra' })] })
  assert.ok(prefixed.contracts.some(c => c.name === 'AstraCard'))
  assert.ok(prefixed.contracts.some(c => c.name === 'AstraDivider'))
})

test('presetElementPlus renders the same semantic document, preserves rich cells in ElTable and supports ProseTable', async t => {
  const runtime = createIntelligentMD({ presets: [presetElementPlus()] })
  const session = runtime.open({ format: 'mdx', documentId: 'el-preset' })
  session.append(portableDoc + '\n\n<TextField label="建议" multiline={true} />')
  session.finish()

  const host = document.createElement('div')
  document.body.append(host)
  const app = Vue.createApp({ render: () => Vue.h(VueMarkdown, { session }) })
  app.mount(host)
  await Vue.nextTick()
  await Vue.nextTick()
  t.after(() => {
    app.unmount()
    session.dispose()
    host.remove()
  })

  assert.ok(host.querySelector('.el-card'))
  assert.ok(host.querySelector('.el-divider'))
  assert.ok(host.querySelector('.el-progress'))
  assert.ok(host.querySelector('.el-slider'))
  assert.ok(host.querySelector('.el-checkbox'))
  assert.ok(host.querySelector('li[data-task-list-item] > p > .imd-el-task-checkbox'))
  assert.ok(host.querySelector('.el-switch'))
  assert.ok(host.querySelector('.el-textarea'))
  // Real ElTable preserving rich Markdown cell nodes
  assert.ok(host.querySelector('.el-table'))
  assert.equal(host.querySelector('.el-table strong')?.textContent, '延迟')
  assert.equal(host.querySelector('.el-table code')?.textContent, '12ms')

  // Styled table option avoids ElTable while keeping Element Plus visual tokens.
  const styledRuntime = createIntelligentMD({ presets: [presetElementPlus({ table: 'styled', prefix: 'El' })] })
  assert.ok(styledRuntime.contracts.some(c => c.name === 'ElCard'))
  const styledSession = styledRuntime.open({ format: 'mdx', documentId: 'el-styled' })
  styledSession.append('| A | B |\n|---|---|\n| 1 | 2 |')
  styledSession.finish()
  const styledHost = document.createElement('div')
  document.body.append(styledHost)
  const styledApp = Vue.createApp({ render: () => Vue.h(VueMarkdown, { session: styledSession }) })
  styledApp.mount(styledHost)
  await Vue.nextTick()
  t.after(() => {
    styledApp.unmount()
    styledSession.dispose()
    styledHost.remove()
  })
  assert.ok(styledHost.querySelector('.imd-el-table'))
  assert.equal(styledHost.querySelector('.el-table'), null)

  // createMDCBlog ProseTable renders real ElTable from standard HTML thead/tbody slots!
  const mdcBlog = createMDCBlog({ presets: [presetElementPlus()] })
  assert.ok(mdcBlog.components.ProseTable && mdcBlog.components.ProseHr && mdcBlog.components.ProseImg)
  const blogHost = document.createElement('div')
  document.body.append(blogHost)
  const blogApp = Vue.createApp({
    render: () => Vue.h(mdcBlog.components.ProseTable, null, {
      default: () => [
        Vue.h('thead', [Vue.h('tr', [Vue.h('th', '列'), Vue.h('th', { style: { textAlign: 'right' } }, '值')])]),
        Vue.h('tbody', [Vue.h('tr', [Vue.h('td', [Vue.h('strong', '速度')]), Vue.h('td', [Vue.h('code', '99')])])])
      ]
    })
  })
  blogApp.mount(blogHost)
  await Vue.nextTick()
  await Vue.nextTick()
  t.after(() => {
    blogApp.unmount()
    blogHost.remove()
  })
  assert.ok(blogHost.querySelector('.el-table'))
  assert.equal(blogHost.querySelector('.el-table strong')?.textContent, '速度')
  assert.equal(blogHost.querySelector('.el-table code')?.textContent, '99')
})

test('presetReka renders the same semantic document, built-in layouts, table and runtime-level ui', async t => {
  const runtime = createIntelligentMD({ presets: [presetReka()] })
  assert.deepEqual(runtime.ui, { Text: 'span' })
  const session = runtime.open({ format: 'mdx', documentId: 'reka-preset' })
  session.append(portableDoc + '\n\n<Accordion defaultOpen="a">\n<AccordionItem value="a" title="折叠项">\n\n详情\n\n</AccordionItem>\n</Accordion>')
  session.finish()

  const host = document.createElement('div')
  document.body.append(host)
  const app = Vue.createApp({ render: () => Vue.h(VueMarkdown, { session }) })
  app.mount(host)
  await Vue.nextTick()
  await Vue.nextTick()
  t.after(() => {
    app.unmount()
    session.dispose()
    host.remove()
  })

  assert.ok(host.querySelector('.imd-rk-card'))
  assert.ok(host.querySelector('.imd-rk-sep'))
  assert.ok(host.querySelector('.imd-rk-progress'))
  assert.ok(host.querySelector('.imd-rk-slider-thumb'))
  assert.ok(host.querySelector('.imd-rk-checkbox'))
  assert.ok(host.querySelector('li[data-task-list-item] > p > .imd-rk-task-checkbox[data-state="checked"]'))
  assert.ok(host.querySelector('li[data-task-list-item] > p > .imd-rk-task-checkbox[data-state="unchecked"]'))
  assert.ok(host.querySelector('.imd-rk-switch'))
  assert.ok(host.querySelector('.imd-rk-accordion'))
  assert.ok(host.querySelector('.imd-rk-table'))
  assert.equal(host.querySelector('.imd-rk-table strong')?.textContent, '延迟')

  const mdcBlog = createMDCBlog({ presets: [presetReka()] })
  assert.ok(mdcBlog.components.ProseTable && mdcBlog.components.ProseHr)
  assert.ok(mdcBlog.components.ProgressBar && mdcBlog.components['progress-bar'])
})

test('Vue and React route table sub-elements thead/tbody/tr/th/td and expose Prose* sub-element components', async t => {
  const VThead = Vue.defineComponent({ setup: (_, { slots }) => () => Vue.h('thead', { 'data-custom': 'thead' }, slots.default?.()) })
  const VTbody = Vue.defineComponent({ setup: (_, { slots }) => () => Vue.h('tbody', { 'data-custom': 'tbody' }, slots.default?.()) })
  const VTr = Vue.defineComponent({ setup: (_, { slots }) => () => Vue.h('tr', { 'data-custom': 'tr' }, slots.default?.()) })
  const VTh = Vue.defineComponent({ props: { align: String }, setup: (p, { slots }) => () => Vue.h('th', { 'data-align': p.align ?? '' }, slots.default?.()) })
  const VTd = Vue.defineComponent({ props: { align: String }, setup: (p, { slots }) => () => Vue.h('td', { 'data-align': p.align ?? '' }, slots.default?.()) })

  const runtime = createIntelligentMD({
    markdown: { thead: VThead, tbody: VTbody, tr: VTr, th: VTh, td: VTd }
  })
  const session = runtime.open({ format: 'mdc', documentId: 'vue-table-sub' })
  session.append('| L | R |\n| :--- | ---: |\n| 1 | 2 |')
  session.finish()

  const host = document.createElement('div')
  document.body.append(host)
  const app = Vue.createApp({ render: () => Vue.h(VueMarkdown, { session }) })
  app.mount(host)
  await Vue.nextTick()
  await Vue.nextTick()
  t.after(() => {
    app.unmount()
    session.dispose()
    host.remove()
  })

  assert.ok(host.querySelector('thead[data-custom="thead"]'))
  assert.ok(host.querySelector('tbody[data-custom="tbody"]'))
  assert.equal(host.querySelectorAll('tr[data-custom="tr"]').length, 2)
  assert.equal(host.querySelectorAll('th[data-align="right"]').length, 1)
  assert.equal(host.querySelectorAll('td[data-align="right"]').length, 1)

  const blog = createMDCBlog({ markdown: { thead: VThead, tbody: VTbody, tr: VTr, th: VTh, td: VTd } })
  assert.ok(blog.components.ProseThead && blog.components.ProseTbody && blog.components.ProseTr && blog.components.ProseTh && blog.components.ProseTd)
})
