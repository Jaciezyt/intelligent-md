import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkMdc from 'remark-mdc'
import type { VNodeChild } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { mapContract, placeInput, point } from '@intelligent-md/map/contract'

const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost/' })
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  SVGElement: dom.window.SVGElement,
  Node: dom.window.Node,
  Event: dom.window.Event
})
after(() => dom.window.close())

const { createApp, defineComponent, h, nextTick, onBeforeUnmount } = await import('vue')
const { IntelligentMarkdown, useInstanceContext } = await import('@intelligent-md/vue')
const { createMDCBlog, blogLayouts } = await import('@intelligent-md/vue/blog')
const { functionPlotView, Plot } = await import('@intelligent-md/function-plot')

const read = (name: string) => readFileSync(new URL('../../docs/examples/' + name, import.meta.url), 'utf8')

type MdcAstNode = {
  type: string
  name?: string
  depth?: number
  value?: string
  url?: string
  alt?: string
  ordered?: boolean
  checked?: boolean | null
  data?: { hName?: string; hProperties?: Record<string, unknown> }
  children?: MdcAstNode[]
}

async function parseWithRemarkMdc(source: string): Promise<MdcAstNode> {
  const proc = unified().use(remarkParse).use(remarkFrontmatter).use(remarkGfm).use(remarkMath).use(remarkMdc)
  return await proc.run(proc.parse(source)) as unknown as MdcAstNode
}

// Mirrors @nuxtjs/mdc's MDCRenderer rendering remark-mdc output into Vue components.
function renderMdcNode(node: MdcAstNode, components: Readonly<Record<string, unknown>>): VNodeChild {
  const kids = (): VNodeChild[] => (node.children ?? []).map(c => renderMdcNode(c, components))
  switch (node.type) {
    case 'root': return h('div', { class: 'mdc-doc' }, kids())
    case 'yaml': return null
    case 'heading': return h('h' + (node.depth ?? 2), kids())
    case 'paragraph': return h('p', kids())
    case 'text': return node.value ?? ''
    case 'strong': return h('strong', kids())
    case 'emphasis': return h('em', kids())
    case 'delete': return h('del', kids())
    case 'image': return h('img', { src: node.url, alt: node.alt })
    case 'list': return h(node.ordered ? 'ol' : 'ul', kids())
    case 'listItem': return h('li', typeof node.checked === 'boolean'
      ? [h('input', { type: 'checkbox', checked: node.checked, disabled: true }), ...kids()]
      : kids())
    case 'table': return h('table', [h('tbody', kids())])
    case 'tableRow': return h('tr', kids())
    case 'tableCell': return h('td', kids())
    case 'containerComponent': {
      const comp = components[node.name ?? ''] ?? 'div'
      const props = node.data?.hProperties ?? {}
      return typeof comp === 'string'
        ? h(comp, props, kids())
        : h(comp as Parameters<typeof h>[0], props, { default: kids })
    }
    default: return node.value ?? kids()
  }
}

const VueSlider = defineComponent({
  name: 'VueSlider',
  props: { value: Number, label: String, min: Number, max: Number, step: Number },
  emits: ['change'],
  setup(props, { emit }) {
    return () => h('input', {
      type: 'range',
      'aria-label': props.label ?? 'slider',
      value: props.value,
      min: props.min,
      max: props.max,
      step: props.step,
      onInput: (e: Event) => emit('change', Number((e.target as HTMLInputElement).value))
    })
  }
})

const VueCard = defineComponent({
  name: 'VueCard',
  props: { title: String },
  setup(props, { slots }) {
    return () => h('section', { class: 'blog-card' }, [
      props.title ? h('h4', props.title) : null,
      h('div', slots.default?.())
    ])
  }
})

const VueButton = defineComponent({
  name: 'VueButton',
  props: { disabled: Boolean },
  emits: ['press'],
  setup(props, { slots, emit }) {
    return () => h('button', { type: 'button', disabled: props.disabled, onClick: () => emit('press') }, slots.default?.())
  }
})

function createVueMap(log: string[]) {
  return defineComponent({
    name: 'VueMap',
    props: { zoom: Number, place: String },
    setup(props) {
      const ctx = useInstanceContext()
      const stop = ctx.handle('flyTo', async input => {
        const target = (input as { place: string }).place
        const coords = await ctx.call('geocode', { place: target }, { signal: new AbortController().signal })
        log.push(`flyTo:${target}:${JSON.stringify(coords)}`)
      })
      onBeforeUnmount(stop)
      return () => h('div', { 'data-map': 'true', 'data-zoom': String(props.zoom), 'data-place': props.place ?? '' })
    }
  })
}

const richMdx = [
  '---',
  'title: Nuxt MDC 笔记',
  'tags: [vue, mdc]',
  '---',
  '',
  '<Stack gap="lg">',
  '<Card title="行程">',
  '## 路线',
  '',
  '~~旧版~~ **新版** ![西湖](https://example.com/wl.jpg)',
  '',
  '- [x] 已完成',
  '',
  '| 景点 | 里程 |',
  '| :--- | ---: |',
  '| 断桥 | 2.4km |',
  '</Card>',
  '<Slider label="缩放" bind="zoom" min={0} max={18} />',
  '<Map id="travel-map" bind="zoom" place="杭州" />',
  '<Button action="travel-map.flyTo" args={{"place":"西湖"}}>去西湖</Button>',
  '<FunctionPlot title="函数 $y=\\sin x$" xMin={-4} xMax={4} curves={[{"expression":"a*sin(x)","label":"$y=a\\\\sin x$"}]} parameters={[{"name":"a","min":1,"max":5,"value":2,"step":1}]} />',
  '</Stack>'
].join('\n')

test('exported MDC parses cleanly with real remark-mdc (inline, auto-YAML and explicit YAML) including complex TeX', async () => {
  const runtime = createIntelligentMD({
    components: {
      Card: VueCard,
      Slider: VueSlider,
      Button: VueButton,
      Map: { ...mapContract, component: createVueMap([]) },
      FunctionPlot: functionPlotView({ Plot, Slider: VueSlider, Button: VueButton, Text: 'span' }),
      MeanValuePlot: { component: 'div', contract: { content: 'none', props: { a: { type: 'number' }, b: { type: 'number' }, constant: { type: 'number' }, linear: { type: 'number' }, quadratic: { type: 'number' } } } },
      FlowChart: { component: 'div', contract: { content: 'none', props: { steps: { type: 'array', items: { type: 'object', fields: { badge: { type: 'string' }, title: { type: 'string' }, detail: { type: 'string' }, tone: { type: 'string' } } } } } } }
    }
  })

  for (const style of ['auto', 'yaml'] as const) {
    const exported = runtime.exportDocument({ source: richMdx, from: 'mdx', to: 'mdc', mdcProps: style })
    assert.deepEqual(exported.diagnostics, [])
    const ast = await parseWithRemarkMdc(exported.content)
    assert.equal(ast.children?.[0].type, 'yaml')
    const stack = ast.children?.[1]
    assert.equal(stack?.type, 'containerComponent')
    assert.equal(stack?.name, 'stack')
    const plot = stack?.children?.find(c => c.name === 'function-plot')
    assert.ok(plot?.data?.hProperties?.[':curves'])
    const curves = JSON.parse(String(plot.data.hProperties[':curves']))
    assert.equal(curves[0].label, '$y=a\\sin x$')
  }

  // mean-value.mdx contains single quotes `f'(\xi)` and backslashes inside JSON array props.
  const mv = runtime.exportDocument({ source: read('mean-value.mdx'), from: 'mdx', to: 'mdc' })
  const mvAst = await parseWithRemarkMdc(mv.content)
  const stack = mvAst.children?.[0]
  assert.equal(stack?.name, 'stack')
  const flowCard = stack?.children?.find(c => c.name === 'card' && c.children?.some(k => k.name === 'flow-chart'))
  const flow = flowCard?.children?.find(k => k.name === 'flow-chart')
  const steps = JSON.parse(String(flow?.data?.hProperties?.[':steps']))
  assert.equal(steps.length, 3)
  assert.ok(steps[2].detail.includes("f'(\\xi)=k"))
})

test('remark-mdc AST renders interactively in Vue 3 with createMDCBlog (bind, action, service, FunctionPlot) and static mode', async t => {
  const calls: string[] = []
  const plotReg = functionPlotView({ Plot, Slider: VueSlider, Button: VueButton, Text: 'span' })
  const registry = {
    Card: VueCard,
    Slider: VueSlider,
    Button: VueButton,
    Map: { ...mapContract, component: createVueMap(calls) },
    FunctionPlot: plotReg
  }
  const services = {
    geocode: { input: placeInput, output: point, run: () => ({ lat: 30.25, lng: 120.14 }) }
  }
  const runtime = createIntelligentMD({ components: registry, services })
  const session = runtime.open({ format: 'mdx', documentId: 'mdc-live', initialState: { zoom: 11 } })
  session.append(richMdx)
  session.finish()
  session.setState('zoom', 15)

  const interactiveMdc = session.export({ format: 'mdc', mode: 'interactive' })
  const staticMdc = session.export({ format: 'mdc', mode: 'static' })
  session.dispose()

  const interactiveAst = await parseWithRemarkMdc(interactiveMdc)
  const blog = createMDCBlog({ components: registry, services })

  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    render: () => h(blog.Provider, { initialState: { zoom: 11 } }, {
      default: () => renderMdcNode(interactiveAst, blog.components)
    })
  })
  app.use(blog.plugin)
  app.mount(host)
  t.after(() => {
    app.unmount()
    host.remove()
  })

  const slider = host.querySelector('input[aria-label="缩放"]') as HTMLInputElement
  const mapEl = host.querySelector('[data-map]')!
  const flyBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === '去西湖')!
  assert.equal(slider.value, '11')
  assert.equal(mapEl.getAttribute('data-zoom'), '11')
  assert.equal(flyBtn.disabled, false)
  assert.equal(host.querySelector('h2')?.textContent, '路线')
  assert.equal(host.querySelector('img')?.getAttribute('src'), 'https://example.com/wl.jpg')
  assert.equal(host.querySelector('del')?.textContent, '旧版')
  assert.ok(host.querySelector('svg'))

  slider.value = '17'
  slider.dispatchEvent(new dom.window.Event('input'))
  await nextTick()
  assert.equal(mapEl.getAttribute('data-zoom'), '17')

  flyBtn.click()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(calls, ['flyTo:西湖:{"lat":30.25,"lng":120.14}'])

  // Static mode without Provider: baked zoom=15 and standalone layouts work cleanly.
  const staticAst = await parseWithRemarkMdc(staticMdc)
  const staticHost = document.createElement('div')
  document.body.append(staticHost)
  const staticApp = createApp({
    render: () => renderMdcNode(staticAst, {
      ...blog.components,
      stack: blogLayouts.Stack
    })
  })
  staticApp.mount(staticHost)
  t.after(() => {
    staticApp.unmount()
    staticHost.remove()
  })
  assert.equal((staticHost.querySelector('input[aria-label="缩放"]') as HTMLInputElement).value, '15')
  assert.equal(staticHost.querySelector('[data-map]')?.getAttribute('data-zoom'), '15')
})

test('Vue IntelligentMarkdown renders GFM tables, strikethrough, task lists and images', t => {
  const runtime = createIntelligentMD()
  const session = runtime.open({ format: 'mdc', documentId: 'gfm-vue' })
  session.append('![图](https://example.com/1.png)\n\n~~删~~\n\n- [x] 完成\n\n| A | B |\n| :--- | ---: |\n| 1 | 2 |')
  session.finish()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    render: () => h(IntelligentMarkdown, { session }, {
      image: ({ url, alt }: { url: string; alt: string }) => h('figure', { 'data-custom-img': url }, [h('img', { src: url, alt })])
    })
  })
  app.mount(host)
  t.after(() => {
    app.unmount()
    session.dispose()
    host.remove()
  })
  assert.equal(host.querySelector('[data-custom-img]')?.getAttribute('data-custom-img'), 'https://example.com/1.png')
  assert.equal(host.querySelector('img')?.getAttribute('alt'), '图')
  assert.equal(host.querySelector('del')?.textContent, '删')
  assert.equal((host.querySelector('ul[data-task-list] > li[data-task-list-item] > p > input[type="checkbox"]') as HTMLInputElement).checked, true)
  assert.equal((host.querySelector('li[data-task-list-item]') as HTMLElement).style.listStyle, 'none')
  assert.equal(host.querySelectorAll('table td').length, 2)
})
