import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import { createIntelligentMD, type Runtime } from '@intelligent-md/runtime'
import type { MapController } from '@intelligent-md/map/view'
import type { UILibrary } from '@intelligent-md/vue'

const { window } = new JSDOM('<!doctype html><body></body>')
const { document, Element, HTMLElement, SVGElement, Node, Event } = window
Object.assign(globalThis, { window, document, Element, HTMLElement, SVGElement, Node, Event })
const guard = registerHooks({
  resolve(specifier, context, next) {
    if (/^(?:@intelligent-md\/components|element-plus|reka-ui|leaflet)(?:\/|$)/.test(specifier)
      || /\/(?:canvas|leaflet)\.ts$/.test(specifier)) {
      throw new Error('View depends on an example or SDK bridge: ' + specifier)
    }
    return next(specifier, context)
  }
})
after(() => {
  guard.deregister()
  window.close()
})
const { createApp, defineComponent, h, nextTick, ref, shallowRef } = await import('vue')
const { IntelligentMarkdown, useComponents } = await import('@intelligent-md/vue')
const { functionPlotView } = await import('@intelligent-md/function-plot/view')
const { mapView } = await import('@intelligent-md/map/view')
const Button = {
  component: defineComponent({
    emits: ['activate'],
    setup: (_, { emit, slots }) => () => h('button', { class: 'host-button', onClick: () => emit('activate') }, slots.default?.())
  }),
  events: { press: 'activate' }
}
const Text = defineComponent({ setup: (_, { slots }) => () => h('span', { class: 'host-text' }, slots.default?.()) })
const tick = () => new Promise<void>(resolve => setImmediate(resolve))

function mount(t: TestContext, runtime: Runtime, source: string) {
  const session = runtime.open({ format: 'mdx', documentId: 'views', initialState: { zoom: 9 } })
  session.append(source)
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  const root = document.createElement('div')
  const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
  app.mount(root)
  t.after(() => {
    app.unmount()
    session.dispose()
  })
  return { root, session }
}

test('a missing host control is identified before registering a document tag', () => {
  assert.throws(() => functionPlotView({ Plot: 'div', Slider: { component: null }, Button, Text }), /Slider/)
  assert.throws(() => mapView({ MapCanvas: { component: null }, Button, Text }), /MapCanvas/)
})

test('FunctionPlot composes host controls, preserving local values, mappings and the public schema', async t => {
  const Plot = defineComponent({
    inheritAttrs: false,
    emits: ['pick'],
    setup: (_, { attrs, emit }) => () => h('output', { class: 'host-plot', onClick: () => emit('pick', 2) },
      JSON.stringify([attrs.cursor, attrs.values, attrs.series]))
  })
  let input: unknown = null
  const Slider = defineComponent({
    inheritAttrs: false,
    emits: ['update:modelValue'],
    setup: (_, { attrs, emit }) => () => h('button', {
      class: 'host-slider',
      onClick: () => emit('update:modelValue', input)
    }, attrs.label + ' ' + JSON.stringify(attrs.modelValue))
  })
  const FunctionPlot = functionPlotView({
    Text,
    Button,
    Plot: { component: Plot, props: { curves: 'series' }, events: { cursorChange: 'pick' } },
    Slider: { component: Slider, props: { value: 'modelValue' }, events: { change: 'update:modelValue' }, encode: { value: (n: number) => [n], step: (n: number) => n.toString() }, decode: { change: (a: number[]) => a[0] } }
  })
  const runtime = createIntelligentMD({ layouts: false, components: { FunctionPlot } })
  const prompt = runtime.generatePrompt({ format: 'mdx' })
  assert.deepEqual(Object.keys(JSON.parse(prompt).components), ['FunctionPlot'])
  assert.doesNotMatch(prompt, /Slider|Button|modelValue|pick|series|host-plot/)
  const source = '<FunctionPlot title="曲线" curves={[{"expression":"a*x"}]} parameters={[{"name":"a","min":0,"max":4,"value":1}]} />'
  const { root, session } = mount(t, runtime, source + '\n\n' + source)
  const [left, right] = root.querySelectorAll('figure')
  const output = left.querySelector<HTMLElement>('.host-plot')!
  const slider = left.querySelector<HTMLButtonElement>('.host-slider')!
  assert.equal(left.querySelector('.host-text')?.textContent, '曲线')
  assert.equal(slider.textContent, 'a [1]')
  for (input of [null, [NaN], [5]]) {
    slider.click()
    await nextTick()
    assert.equal(left.querySelector('.host-slider'), slider)
    assert.equal(slider.textContent, 'a [1]')
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  }
  input = [3]
  slider.click()
  output.click()
  await nextTick()
  assert.deepEqual(JSON.parse(output.textContent!), [2, { a: 3 }, [{ expression: 'a*x' }]])
  assert.equal(slider.textContent, 'a [3]')
  assert.equal(right.querySelector('.host-slider')?.textContent, 'a [1]')
  left.querySelector<HTMLButtonElement>('.host-button')!.click()
  await nextTick()
  assert.deepEqual(JSON.parse(output.textContent!), [0, { a: 1 }, [{ expression: 'a*x' }]])
  assert.deepEqual(session.getSnapshot().state, { zoom: 9 })
  assert.equal(root.querySelectorAll('svg,input').length, 0)
})

test('Map uses the host canvas, status and buttons, dropping stale ready notifications after retry', async t => {
  const attempts: Array<{ signal: AbortSignal; ready: (api: unknown) => void; fail: () => void }> = []
  const MapCanvas = defineComponent({
    inheritAttrs: false,
    setup(_, { attrs }) {
      attempts.push({ signal: attrs.signal as AbortSignal, ready: attrs.onLoaded as typeof attempts[number]['ready'], fail: attrs.onFailure as () => void })
      return () => h('div', { class: 'host-canvas' }, String(attrs.level))
    }
  })
  const Map = mapView({ Button, Text, MapCanvas: { component: MapCanvas, props: { zoom: 'level' }, events: { ready: 'loaded' } } })
  const runtime = createIntelligentMD({ components: { Map }, services: { geocode: () => ({ lat: 30, lng: 120 }) } })
  const { root, session } = mount(t, runtime, '<Map place="杭州" bind="zoom" id="trip" />')
  let zoom = 1
  let notify = () => {}
  let pans = 0
  let listeners = 0
  const controller: MapController = {
    getZoom: () => zoom,
    setZoom(n) { zoom = n },
    panTo() { pans++ },
    fitBounds() {},
    onZoomEnd(fn) {
      notify = fn
      listeners++
      return () => {
        listeners--
      }
    }
  }
  attempts[0].fail()
  await nextTick()
  assert.equal(attempts[0].signal.aborted, true)
  const retry = root.querySelector<HTMLButtonElement>('.host-button')!
  assert.equal(retry.textContent, '重试地图')
  retry.click()
  await nextTick()
  attempts[0].ready(controller)
  assert.equal(listeners, 0)
  // A partial API cannot serve document actions. Keep the failure local and retryable.
  attempts[1].ready({ ...controller, panTo: undefined })
  await nextTick()
  assert.equal(attempts[1].signal.aborted, true)
  assert.equal(listeners, 0)
  assert.equal(pans, 0)
  assert.ok(session.getSnapshot().diagnostics.some(d => d.code === 'RENDER_FAILED'))
  root.querySelector<HTMLButtonElement>('.host-button')!.click()
  await nextTick()
  attempts[2].ready(controller)
  attempts[1].fail()
  await tick()
  assert.equal(root.querySelector('.host-text')?.textContent, '杭州')
  assert.equal(zoom, 9)
  assert.equal(pans, 1)
  assert.equal(listeners, 1)
  zoom = 11
  notify()
  await nextTick()
  assert.equal(session.getSnapshot().state.zoom, 11)
  assert.equal(root.querySelector('.host-canvas')?.textContent, '11')
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  session.dispose()
  assert.equal(listeners, 0)
  assert.equal(attempts[2].signal.aborted, true)
})

for (const format of ['mdx', 'mdc'] as const) {
  test(format + ' custom Vue views share mapped controls and layouts without registering private UI', async t => {
    const sends: Array<(payload: unknown) => void> = []
    function slider(label: string) {
      return {
        component: defineComponent({
          inheritAttrs: false,
          setup(_, { attrs }) {
            sends.push(attrs['onUpdate:current'] as (value: unknown) => void)
            return () => h('output', label + JSON.stringify(attrs.current))
          }
        }),
        props: { value: 'current' },
        events: { change: 'update:current' },
        encode: { value: (n: number) => [n] },
        decode: { change: (xs: number[]) => xs[0] }
      }
    }
    let mounts = 0
    const Panel = defineComponent({
      setup() {
        mounts++
        const { Stack, Row, Grid, Box, Spacer, Divider, Text, Slider, Button } = useComponents()
        const count = ref(1)
        return () => h(Stack, { class: 'panel-stack' }, () => [
          h(Row, { justify: 'between' }, () => [
            h(Text, null, () => '共 ' + count.value), h(Spacer), h(Button, { onPress: () => { count.value = 1 } }, () => '复位')
          ]),
          h(Divider),
          h(Grid, { columns: 2, gap: 'xs' }, () => h(Box, { padding: 'sm' }, () => h(Slider, {
            modelValue: count.value,
            'onUpdate:modelValue': (n: number) => { count.value = n }
          })))
        ])
      }
    })
    const components = { Panel: { component: Panel, contract: { content: 'none', props: {} } }, Slider: slider('A'), Button } as const
    const runtime = createIntelligentMD({ components })
    const session = runtime.open({ format, documentId: 'panel' })
    const root = document.createElement('div')
    const ui = shallowRef({ Text: 'strong' })
    const app = createApp({ render: () => h(IntelligentMarkdown, { session, ui: ui.value }) })
    t.after(() => {
      app.unmount()
      session.dispose()
    })
    session.append(format === 'mdx' ? '<Panel />' : '::panel\n::')
    session.finish()
    app.mount(root)
    const prompt = runtime.generatePrompt({ format })
    assert.doesNotMatch(prompt, /"text"|"Text"|current|strong|onPress/)
    assert.equal(session.instances().length, 1)
    assert.equal(root.querySelector<HTMLElement>('[data-imd-component=Stack]')?.className, 'panel-stack')
    assert.equal(root.querySelector<HTMLElement>('[data-imd-component=Stack]')?.style.gap, '1rem')
    assert.equal(root.querySelector<HTMLElement>('[data-imd-component=Row]')?.style.justifyContent, 'space-between')
    assert.equal(root.querySelector<HTMLElement>('[data-imd-component=Grid]')?.style.gap, '0.25rem')
    assert.equal(root.querySelector<HTMLElement>('[data-imd-component=Box]')?.style.padding, '0.5rem')
    assert.equal(root.querySelector('[data-imd-component=Spacer]')?.getAttribute('aria-hidden'), 'true')
    assert.ok(root.querySelector('hr'))
    assert.equal(root.querySelector('strong')?.textContent, '共 1')
    assert.equal(root.querySelector('output')?.textContent, 'A[1]')
    sends[0]([4])
    await nextTick()
    assert.equal(root.querySelector('output')?.textContent, 'A[4]')
    const reset = root.querySelector('button')!
    runtime.replaceComponents({ ...components, Slider: slider('B') })
    sends[0]([7])
    await nextTick()
    assert.equal(root.querySelector('output')?.textContent, 'B[4]')
    assert.equal(root.querySelector('button'), reset)
    sends[1]([6])
    ui.value = { Text: 'em' }
    await nextTick()
    assert.equal(root.querySelector('em')?.textContent, '共 6')
    reset.click()
    await nextTick()
    assert.equal(root.querySelector('output')?.textContent, 'B[1]')
    assert.equal(mounts, 1)
    assert.deepEqual(session.getSnapshot().state, {})
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    assert.equal(runtime.generatePrompt({ format }), prompt)
  })
}

test('a missing private control fails locally and retries with the host library', async t => {
  const runtime = createIntelligentMD({ components: { FunctionPlot: functionPlotView(), Slider: 'input', Button } })
  const session = runtime.open({ documentId: 'local-failure', format: 'mdx' })
  session.append('<FunctionPlot curves={[{"expression":"x"}]} />\n\n## 后文')
  session.finish()
  const root = document.createElement('div')
  const ui = shallowRef<UILibrary>({ Text })
  const app = createApp({ render: () => h(IntelligentMarkdown, { session, ui: ui.value }) })
  t.after(() => {
    app.unmount()
    session.dispose()
  })
  app.mount(root)
  await nextTick()
  assert.equal(root.querySelector('h2')?.textContent, '后文')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')
  assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), ['RENDER_FAILED'])
  ui.value = { Text, Plot: defineComponent({ inheritAttrs: false, render: () => h('canvas') }) }
  await nextTick()
  root.querySelector('button')!.click()
  await nextTick()
  assert.ok(root.querySelector('figure canvas'))
  assert.equal(root.querySelector('button')?.textContent, '复位')
  assert.deepEqual(session.getSnapshot().diagnostics, [])
})

test('private and local overrides stay inside their own Vue renderer and never change standalone tags', async t => {
  const Panel = defineComponent({
    setup() {
      const { Button, Text } = useComponents()
      const { Text: Heading } = useComponents({ Text: 'h3' })
      return () => h('section', [
        h(Heading, null, () => '标题'),
        h(Text, null, () => '内容'),
        h(Button, null, () => '内部按钮')
      ])
    }
  })
  const runtime = createIntelligentMD({
    layouts: false,
    components: { Button, Panel: { component: Panel, contract: { content: 'none', props: {} } } }
  })
  function render(id: string, ui: UILibrary) {
    const session = runtime.open({ documentId: id, format: 'mdx' })
    session.append('<Panel />\n\n<Button>\n外部按钮\n</Button>')
    session.finish()
    const root = document.createElement('div')
    const app = createApp({ render: () => h(IntelligentMarkdown, { session, ui }) })
    t.after(() => {
      app.unmount()
      session.dispose()
    })
    app.mount(root)
    return root
  }
  const first = render('one', { Text: 'span', Button: 'a' })
  const second = render('two', { Text: 'em' })
  assert.equal(first.querySelector('section a')?.textContent, '内部按钮')
  assert.equal(second.querySelector('section .host-button')?.textContent, '内部按钮')
  assert.equal(first.querySelector('section span')?.textContent, '内容')
  assert.equal(second.querySelector('section em')?.textContent, '内容')
  for (const root of [first, second]) {
    assert.equal(root.querySelector('h3')?.textContent, '标题')
    assert.equal(root.querySelector('[data-imd-component=Button] .host-button')?.textContent, '外部按钮')
  }
  assert.deepEqual(Object.keys(JSON.parse(runtime.generatePrompt({ format: 'mdx' })).components), ['Button', 'Panel'])
})
