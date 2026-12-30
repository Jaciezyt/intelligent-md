import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { compile, evaluate } from '@mdx-js/mdx'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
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
  Event: dom.window.Event,
  IS_REACT_ACT_ENVIRONMENT: true
})
after(() => dom.window.close())

const React = await import('react')
const jsxRuntime = await import('react/jsx-runtime')
const { act, createElement: h, StrictMode } = React
const { createRoot } = await import('react-dom/client')
const { IntelligentMarkdown, useInstanceContext } = await import('@intelligent-md/react')
const { createMDXBlog, blogLayouts } = await import('@intelligent-md/react/blog')
const { functionPlotView, Plot } = await import('@intelligent-md/function-plot/react')

const read = (name: string) => readFileSync(new URL('../../docs/examples/' + name, import.meta.url), 'utf8')

type TestSliderProps = {
  value?: number
  label?: string
  min?: number
  max?: number
  step?: number
  onChange?: (n: number) => void
}

function TestSlider({ value = 0, label, min = 0, max = 100, step = 1, onChange }: TestSliderProps) {
  return h('input', {
    type: 'range',
    'aria-label': label ?? 'slider',
    value,
    min,
    max,
    step,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(Number(e.currentTarget.value))
  })
}

function TestCard({ title, children }: { title?: string; children?: React.ReactNode }) {
  return h('section', { className: 'blog-card' }, [
    title ? h('h4', { key: 't' }, title) : null,
    h('div', { key: 'b' }, children)
  ])
}

function TestButton({ disabled, onClick, children }: { disabled?: boolean; onClick?: () => void; children?: React.ReactNode }) {
  return h('button', { type: 'button', disabled, onClick }, children)
}

function createTestMap(log: string[]) {
  return function TestMap({ zoom = 8, place }: { zoom?: number; place?: string }) {
    const ctx = useInstanceContext()
    React.useEffect(() => ctx.handle('flyTo', async input => {
      const target = (input as { place: string }).place
      const coords = await ctx.call('geocode', { place: target }, { signal: new AbortController().signal })
      log.push(`flyTo:${target}:${JSON.stringify(coords)}`)
    }), [ctx])
    return h('div', { 'data-map': 'true', 'data-zoom': String(zoom), 'data-place': place ?? '' }, `map:${zoom}`)
  }
}

const fullBlogSource = [
  '---',
  'title: 西湖交互笔记',
  'date: 2026-12-29',
  'tags: [travel, math]',
  '---',
  '',
  '<Stack gap="lg">',
  '<Card title="行程概览">',
  '## 路线与费用',
  '',
  '预算 $100 且 0 <= a < b，对象示例 {foo}，~~旧路线~~ **新路线**。',
  '',
  '![西湖](https://example.com/westlake.jpg "西湖风光")',
  '',
  '- [x] 断桥残雪',
  '- [ ] 曲院风荷',
  '',
  '| 景点 | 距离 |',
  '| :--- | ---: |',
  '| 断桥 | 2.4km |',
  '',
  '行内公式 $f\'(\\xi)=0$ 与块公式：',
  '',
  '$$',
  '\\int_0^\\pi \\sin x\\,dx = 2',
  '$$',
  '</Card>',
  '<Slider label="缩放" bind="zoom" min={0} max={18} />',
  '<Map id="travel-map" bind="zoom" place="杭州" />',
  '<Button action="travel-map.flyTo" args={{"place":"西湖"}}>查看西湖</Button>',
  '<FunctionPlot title="正弦 $y=\\sin x$" xMin={-4} xMax={4} curves={[{"expression":"a*sin(x)","label":"$y=a\\\\sin x$"}]} parameters={[{"name":"a","min":1,"max":5,"value":2,"step":1}]} />',
  '</Stack>'
].join('\n')

test('exported MDX compiles with real @mdx-js/mdx and renders in static zero-runtime mode', async t => {
  const runtime = createIntelligentMD({
    components: {
      Card: TestCard,
      Slider: TestSlider,
      Button: { component: TestButton, events: { press: 'onClick' } },
      Map: { ...mapContract, component: createTestMap([]) },
      FunctionPlot: functionPlotView({ Plot, Slider: TestSlider, Button: { component: TestButton, events: { press: 'onClick' } }, Text: 'span' })
    }
  })

  const session = runtime.open({ format: 'mdx', documentId: 'post', initialState: { zoom: 10 } })
  session.append(fullBlogSource)
  session.finish()
  session.setState('zoom', 14)

  const staticMdx = session.export({ mode: 'static', actionFallback: 'strip-attrs' })
  session.dispose()

  const compiled = await compile(staticMdx, { remarkPlugins: [remarkFrontmatter, remarkGfm, remarkMath] })
  assert.ok(String(compiled).length > 0)

  const { default: Post } = await evaluate(staticMdx, {
    ...jsxRuntime,
    remarkPlugins: [remarkFrontmatter, remarkGfm, remarkMath]
  })

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    host.remove()
  })

  // Render with plain static components & standalone layouts — NO BlogProvider required.
  const StaticPlot = createMDXBlog({
    components: {
      FunctionPlot: functionPlotView({ Plot, Slider: TestSlider, Button: { component: TestButton, events: { press: 'onClick' } }, Text: 'span' })
    }
  }).components.FunctionPlot

  act(() => {
    root.render(h(StrictMode, null, h(Post, {
      components: {
        ...blogLayouts,
        Card: TestCard,
        Slider: TestSlider,
        Button: TestButton,
        Map: ({ zoom, place }: { zoom?: number; place?: string }) => h('div', { 'data-static-map': `${place}:${zoom}` }),
        FunctionPlot: StaticPlot
      }
    })))
  })

  assert.equal(host.querySelector('h2')?.textContent, '路线与费用')
  assert.equal(host.querySelector('img')?.getAttribute('src'), 'https://example.com/westlake.jpg')
  assert.equal(host.querySelector('del')?.textContent, '旧路线')
  assert.equal(host.querySelectorAll('table th').length, 2)
  assert.equal(host.querySelectorAll('input[type="checkbox"]').length, 2)
  assert.equal((host.querySelector('input[aria-label="缩放"]') as HTMLInputElement).value, '14')
  assert.equal(host.querySelector('[data-static-map]')?.getAttribute('data-static-map'), '杭州:14')
  assert.ok(host.querySelector('svg'))
  assert.doesNotMatch(host.textContent ?? '', /title:\s*西湖交互笔记/)
})

test('exported interactive MDX runs on real @mdx-js/mdx + createMDXBlog with live bind, actions and services', async t => {
  const calls: string[] = []
  const plotReg = functionPlotView({ Plot, Slider: TestSlider, Button: { component: TestButton, events: { press: 'onClick' } }, Text: 'span' })
  const registry = {
    Card: TestCard,
    Slider: TestSlider,
    Button: { component: TestButton, events: { press: 'onClick' } },
    Map: { ...mapContract, component: createTestMap(calls) },
    FunctionPlot: plotReg
  }
  const services = {
    geocode: {
      input: placeInput,
      output: point,
      run: () => ({ lat: 30.25, lng: 120.14 })
    }
  }
  const runtime = createIntelligentMD({ components: registry, services })
  const exported = runtime.exportDocument({ source: fullBlogSource, from: 'mdx', to: 'mdx', mode: 'interactive' })
  assert.ok(exported.diagnostics.every(d => d.severity === 'warning'))

  const { default: Post } = await evaluate(exported.content, {
    ...jsxRuntime,
    remarkPlugins: [remarkFrontmatter, remarkGfm, remarkMath]
  })

  const blog = createMDXBlog({ components: registry, services })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    host.remove()
  })

  act(() => {
    root.render(h(StrictMode, null, h(blog.Provider, { initialState: { zoom: 9 } }, h(Post, { components: blog.components }))))
  })

  const slider = host.querySelector('input[aria-label="缩放"]') as HTMLInputElement
  const mapEl = host.querySelector('[data-map]')!
  const flyBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent === '查看西湖')!
  assert.equal(slider.value, '9')
  assert.equal(mapEl.getAttribute('data-zoom'), '9')
  assert.equal(flyBtn.disabled, false)

  act(() => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!
    setter.call(slider, '16')
    slider.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  assert.equal(mapEl.getAttribute('data-zoom'), '16')

  await act(async () => {
    flyBtn.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
  assert.deepEqual(calls, ['flyTo:西湖:{"lat":30.25,"lng":120.14}'])
})

test('exported layout.mdx and mean-value.mdx compile cleanly with @mdx-js/mdx and React renderer renders GFM/images', async t => {
  const runtime = createIntelligentMD({
    components: {
      Card: TestCard,
      Slider: TestSlider,
      Button: { component: TestButton, events: { press: 'onClick' } },
      MeanValuePlot: { component: () => h('div'), contract: { content: 'none', props: { a: { type: 'number' }, b: { type: 'number' }, constant: { type: 'number' }, linear: { type: 'number' }, quadratic: { type: 'number' } } } },
      FlowChart: { component: () => h('div'), contract: { content: 'none', props: { steps: { type: 'array', items: { type: 'object', fields: { badge: { type: 'string' }, title: { type: 'string' }, detail: { type: 'string' }, tone: { type: 'string' } } } } } } }
    }
  })

  for (const name of ['layout.mdx', 'mean-value.mdx']) {
    const exported = runtime.exportDocument({ source: read(name), from: 'mdx', to: 'mdx' })
    assert.deepEqual(exported.diagnostics, [], name)
    const compiled = await compile(exported.content, { remarkPlugins: [remarkFrontmatter, remarkGfm, remarkMath] })
    assert.ok(String(compiled).length > 0, name)
  }

  const session = runtime.open({ format: 'mdx', documentId: 'gfm-react' })
  session.append('![图](https://example.com/1.png)\n\n~~删~~\n\n- [x] 完成\n\n| A | B |\n| :--- | ---: |\n| 1 | 2 |')
  session.finish()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    session.dispose()
    host.remove()
  })
  act(() => root.render(h(IntelligentMarkdown, {
    session,
    renderImage: ({ url, alt }) => h('figure', { 'data-custom-img': url }, h('img', { src: url, alt }))
  })))
  assert.equal(host.querySelector('[data-custom-img]')?.getAttribute('data-custom-img'), 'https://example.com/1.png')
  assert.equal(host.querySelector('img')?.getAttribute('alt'), '图')
  assert.equal(host.querySelector('del')?.textContent, '删')
  assert.equal((host.querySelector('ul[data-task-list] > li[data-task-list-item] > p > input[type="checkbox"]') as HTMLInputElement).checked, true)
  assert.equal((host.querySelector('li[data-task-list-item]') as HTMLElement).style.listStyle, 'none')
  assert.equal(host.querySelectorAll('table td').length, 2)
})
