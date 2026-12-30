import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import type { ReactNode } from 'react'
import { createIntelligentMD, type Registration, type Runtime, type Services, type Session } from '@intelligent-md/runtime'
import type { MapAdapter, MapController, MapDrawing } from '@intelligent-md/map/react'
import type { RendererMessages, SkeletonOption, UILibrary } from '@intelligent-md/react'

const { window } = new JSDOM('<!doctype html><body></body>')
const { document, Element, HTMLElement, SVGElement, Node, Event } = window
let width = 320
let observers = 0
let resize: () => void
Object.defineProperties(HTMLElement.prototype, { clientWidth: { get: () => width }, clientHeight: { value: 260 } })
class Observer {
  constructor(fn: () => void) { resize = fn }
  observe() { observers++ }
  disconnect() { observers-- }
}
Object.assign(globalThis, {
  window,
  document,
  Element,
  HTMLElement,
  SVGElement,
  Node,
  Event,
  ResizeObserver: Observer,
  IS_REACT_ACT_ENVIRONMENT: true
})

// Verify @intelligent-md/react and React kit views never import Vue.
const guard = registerHooks({
  resolve(specifier, context, next) {
    if (/^(?:@intelligent-md\/(?:vue|components)|@vue|vue|element-plus|reka-ui|leaflet)(?:\/|$)/.test(specifier)
      || /\/kits\/(?:map|function-plot)\/src\/(?:view|canvas|leaflet|index)\.ts$/.test(specifier)) {
      throw new Error('React view depends on Vue or an example SDK: ' + specifier)
    }
    return next(specifier, context)
  }
})
after(() => {
  guard.deregister()
  window.close()
})

const { act, createElement: h, memo, StrictMode, useEffect, useState } = await import('react')
const { createRoot } = await import('react-dom/client')
const { IntelligentMarkdown, useComponents, useInstanceContext, useStreaming } = await import('@intelligent-md/react')
const { functionPlotView, Plot } = await import('@intelligent-md/function-plot/react')
const { createMapView, mapContract, mapFallback, mapView } = await import('@intelligent-md/map/react')

const tick = () => new Promise<void>(resolve => setImmediate(resolve))

const Button = {
  component: function HostButton({ onActivate, children }: { onActivate?: () => void; children?: ReactNode }) {
    return h('button', { className: 'host-button', onClick: () => onActivate?.() }, children)
  },
  events: { press: 'activate' }
}

function Text({ children, role }: { children?: ReactNode; role?: string }) {
  return h('span', { className: 'host-text', role }, children)
}

type RenderProps = {
  ui?: UILibrary
  skeleton?: SkeletonOption
  messages?: RendererMessages
}

function mountSession(t: TestContext, session: Session, initial: RenderProps = {}) {
  const rootEl = document.body.appendChild(document.createElement('div'))
  const reactRoot = createRoot(rootEl, { onCaughtError: () => {} })
  const render = (props: RenderProps = initial) => {
    act(() => {
      reactRoot.render(h(IntelligentMarkdown, { session, ...props }))
    })
  }
  t.after(() => {
    if (rootEl.isConnected) {
      act(() => {
        reactRoot.unmount()
      })
      rootEl.remove()
    }
    session.dispose()
  })
  render(initial)
  return { root: rootEl, render }
}

function mountDoc(t: TestContext, runtime: Runtime, source: string, initial: RenderProps = {}) {
  const session = runtime.open({ format: 'mdx', documentId: 'views', initialState: { zoom: 9 } })
  session.append(source)
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  const { root, render } = mountSession(t, session, initial)
  return { root, session, render }
}

test('useStreaming stays reactive without remounting across partial -> complete', t => {
  let mounts = 0
  function Card({ title, note }: { title?: string; note?: string }) {
    useEffect(() => {
      mounts++
    }, [])
    const streaming = useStreaming()
    return h(
      'section',
      { 'data-live': streaming ? 'yes' : 'no' },
      h('h3', null, title || 'skel'),
      note ? h('p', null, note) : null
    )
  }
  const runtime = createIntelligentMD({
    components: {
      Info: {
        component: Card,
        contract: { content: 'none', props: { title: { type: 'string', required: true }, note: { type: 'string' } } },
        preview: 'partial'
      }
    }
  })
  const session = runtime.open({ format: 'mdx', documentId: 'live' })
  const { root } = mountSession(t, session)

  act(() => {
    session.append('<Info ')
    session.flush()
  })
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('[data-imd-component=Info]')?.hasAttribute('data-imd-streaming'), true)
  assert.equal(root.querySelector('section')?.getAttribute('data-live'), 'yes')
  assert.equal(root.querySelector('h3')?.textContent, 'skel')

  act(() => {
    session.append('title="测试标题" note="补充')
    session.flush()
  })
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('h3')?.textContent, '测试标题')
  assert.equal(root.querySelector('p')?.textContent, '补充')

  act(() => {
    session.append('内容" />')
    session.finish()
  })
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('[data-imd-component=Info]')?.hasAttribute('data-imd-streaming'), false)
  assert.equal(root.querySelector('section')?.getAttribute('data-live'), 'no')
  assert.equal(root.querySelector('p')?.textContent, '补充内容')
})

test('component skeletons (including React.memo) render in place with zero premature service calls and support runtime swap', async t => {
  let mediaCalls = 0
  const FeatureCardSkeleton = memo(function FeatureCardSkeleton({ title, description }: { title?: string; description?: string }) {
    return h('div', { className: 'imd-feature' }, h('strong', null, title), h('div', null, description))
  })
  const FeatureCard: Registration = {
    contract: {
      content: 'none',
      props: {
        title: { type: 'string', required: true },
        image: { type: 'enum', values: ['cover'], required: true },
        description: { type: 'string' }
      }
    },
    services: ['media.resolve'],
    requires: { props: { image: ['media.resolve'] } },
    skeleton: FeatureCardSkeleton,
    component: function FeatureCardView({ title, image, description }: { title?: string; image?: string; description?: string }) {
      const ctx = useInstanceContext()
      const [src, setSrc] = useState('')
      useEffect(() => {
        void ctx.call('media.resolve', image ?? '', { signal: new AbortController().signal }).then(res => {
          setSrc((res as { src: string }).src)
        })
      }, [ctx, image])
      return h('div', { className: 'imd-feature' }, src ? h('img', { src }) : null, h('strong', null, title), h('div', null, description))
    }
  }
  const runtime = createIntelligentMD({
    components: { FeatureCard },
    services: {
      'media.resolve': () => {
        mediaCalls++
        return { src: '/cover.jpg', alt: '封面' }
      }
    }
  })
  const session = runtime.open({ format: 'mdx', documentId: 's' })
  const { root } = mountSession(t, session)

  act(() => {
    session.append('<Stack>\n<FeatureCard image="cover" title="千禧年" description="黎曼猜想')
    session.flush()
  })
  assert.equal(mediaCalls, 0)
  const pending = root.querySelector('[data-imd-component=FeatureCard][data-imd-pending]')
  assert.ok(pending)
  assert.equal(pending.querySelector('strong')?.textContent, '千禧年')
  assert.match(pending.textContent ?? '', /黎曼猜想/)
  assert.equal(root.querySelector('img'), null)

  function AltSkeleton({ title }: { title?: string }) {
    return h('div', { className: 'custom-skel' }, 'ALT:' + (title ?? ''))
  }
  act(() => {
    runtime.replaceComponents({ FeatureCard: { ...FeatureCard, skeleton: AltSkeleton } })
  })
  assert.equal(root.querySelector('.custom-skel')?.textContent, 'ALT:千禧年')
  assert.equal(mediaCalls, 0)

  await act(async () => {
    session.append('" />\n</Stack>')
    session.finish()
    await tick()
  })
  assert.equal(root.querySelector('[data-imd-pending]'), null)
  assert.equal(mediaCalls, 1)
  assert.equal(root.querySelector('img')?.getAttribute('src'), '/cover.jpg')
})

test('renderer skeleton prop activates default skeleton only when opted in and never mounts target', t => {
  let mounted = 0
  const Widget: Registration = {
    contract: { content: 'none', props: { place: { type: 'string' } } },
    services: ['geo'],
    component: function WidgetView({ place }: { place?: string }) {
      const ctx = useInstanceContext()
      useEffect(() => {
        mounted++
        void ctx.call('geo', place ?? '', { signal: new AbortController().signal })
      }, [ctx, place])
      return h('p', null, place)
    }
  }
  const runtime = createIntelligentMD({ components: { Widget }, services: { geo: () => 'ok' } })

  const sOff = runtime.open({ format: 'mdx', documentId: 'off' })
  const rOff = mountSession(t, sOff).root
  act(() => {
    sOff.append('<Widget place="杭州')
    sOff.flush()
  })
  assert.equal(rOff.querySelector('[data-imd-pending]'), null)
  assert.equal(mounted, 0)

  const sOn = runtime.open({ format: 'mdx', documentId: 'on' })
  const rOn = mountSession(t, sOn, {
    skeleton: true,
    messages: { loading: name => 'Loading ' + name + '...' }
  }).root
  act(() => {
    sOn.append('<Widget place="杭州')
    sOn.flush()
  })
  const skel = rOn.querySelector('[data-imd-component=Widget][data-imd-pending] .imd-skeleton')
  assert.ok(skel)
  assert.equal(skel.getAttribute('aria-label'), 'Loading Widget...')
  assert.equal(mounted, 0)

  const sLayout = runtime.open({ format: 'mdx', documentId: 'layout' })
  const rLayout = mountSession(t, sLayout, { skeleton: true }).root
  act(() => {
    sLayout.append('<Stack gap="md')
    sLayout.flush()
  })
  assert.equal(rLayout.querySelector('[data-imd-pending]'), null)

  const rtOptOut = createIntelligentMD({ components: { Widget: { ...Widget, skeleton: false } }, services: { geo: () => 'ok' } })
  const sOptOut = rtOptOut.open({ format: 'mdx', documentId: 'opt-out' })
  const rOptOut = mountSession(t, sOptOut, { skeleton: true }).root
  act(() => {
    sOptOut.append('<Widget place="杭州')
    sOptOut.flush()
  })
  assert.equal(rOptOut.querySelector('[data-imd-pending]'), null)
  assert.equal(mounted, 0)
})

test('a missing host control is identified before registering a document tag', () => {
  assert.throws(() => functionPlotView({ Plot: 'div', Slider: { component: null }, Button, Text }), /Slider/)
  assert.throws(() => mapView({ MapCanvas: { component: null }, Button, Text }), /MapCanvas/)
})

test('FunctionPlot composes host controls, preserving local values, mappings and the public schema', t => {
  function HostPlot({ cursor, values, series, onPick }: {
    cursor: number
    values: Record<string, number>
    series: unknown
    onPick: (n: number) => void
  }) {
    return h('output', { className: 'host-plot', onClick: () => onPick(2) }, JSON.stringify([cursor, values, series]))
  }
  let input: unknown = null
  function HostSlider(props: Record<string, unknown>) {
    const update = props['onUpdate:modelValue'] as (v: unknown) => void
    return h('button', { className: 'host-slider', onClick: () => update(input) }, props.label + ' ' + JSON.stringify(props.modelValue))
  }
  const FunctionPlot = functionPlotView({
    Text,
    Button,
    Plot: { component: HostPlot, props: { curves: 'series' }, events: { cursorChange: 'pick' } },
    Slider: {
      component: HostSlider,
      props: { value: 'modelValue' },
      events: { change: 'update:modelValue' },
      encode: { value: (n: number) => [n], step: (n: number) => n.toString() },
      decode: { change: (a: number[]) => a[0] }
    }
  })
  const runtime = createIntelligentMD({ layouts: false, components: { FunctionPlot } })
  const prompt = runtime.generatePrompt({ format: 'mdx' })
  assert.deepEqual(Object.keys(JSON.parse(prompt).components), ['FunctionPlot'])
  assert.doesNotMatch(prompt, /Slider|Button|modelValue|pick|series|host-plot/)
  const source = '<FunctionPlot title="曲线" curves={[{"expression":"a*x"}]} parameters={[{"name":"a","min":0,"max":4,"value":1}]} />'
  const { root, session } = mountDoc(t, runtime, source + '\n\n' + source)
  const [left, right] = root.querySelectorAll('figure')
  const output = left.querySelector<HTMLElement>('.host-plot')!
  const slider = left.querySelector<HTMLButtonElement>('.host-slider')!
  assert.equal(left.querySelector('.host-text')?.textContent, '曲线')
  assert.equal(slider.textContent, 'a [1]')
  for (input of [null, [NaN], [5]]) {
    act(() => {
      slider.click()
    })
    assert.equal(left.querySelector('.host-slider'), slider)
    assert.equal(slider.textContent, 'a [1]')
    assert.deepEqual(session.getSnapshot().diagnostics, [])
  }
  input = [3]
  act(() => {
    slider.click()
    output.click()
  })
  assert.deepEqual(JSON.parse(output.textContent!), [2, { a: 3 }, [{ expression: 'a*x' }]])
  assert.equal(slider.textContent, 'a [3]')
  assert.equal(right.querySelector('.host-slider')?.textContent, 'a [1]')
  act(() => {
    left.querySelector<HTMLButtonElement>('.host-button')!.click()
  })
  assert.deepEqual(JSON.parse(output.textContent!), [0, { a: 1 }, [{ expression: 'a*x' }]])
  assert.deepEqual(session.getSnapshot().state, { zoom: 9 })
  assert.equal(root.querySelectorAll('svg,input').length, 0)
})

test('built-in React Plot renders SVG curves and responds to keyboard navigation', t => {
  const runtime = createIntelligentMD({
    components: {
      Button,
      Slider: 'input',
      FunctionPlot: functionPlotView()
    }
  })
  const { root } = mountDoc(
    t,
    runtime,
    '<FunctionPlot title="$y=x^2$" curves={[{"expression":"x^2"}]} xMin={-2} xMax={2} />',
    { ui: { Text, Plot } }
  )
  const svg = root.querySelector('svg[role="slider"]')
  assert.ok(svg)
  assert.ok(root.querySelector('svg path'))
  assert.equal(svg.getAttribute('aria-valuenow'), '0')
})

for (const format of ['mdx', 'mdc'] as const) {
  test(format + ' custom React views share mapped controls and layouts without registering private UI', t => {
    const sends: Array<(payload: unknown) => void> = []
    function slider(label: string) {
      return {
        component: function MappedSlider(props: Record<string, unknown>) {
          const listener = props['onUpdate:current'] as (value: unknown) => void
          if (!sends.includes(listener)) sends.push(listener)
          return h('output', null, label + JSON.stringify(props.current))
        },
        props: { value: 'current' },
        events: { change: 'update:current' },
        encode: { value: (n: number) => [n] },
        decode: { change: (xs: number[]) => xs[0] }
      }
    }
    let mounts = 0
    function Panel() {
      useEffect(() => {
        mounts++
      }, [])
      const { Stack, Row, Grid, Box, Spacer, Divider, Text: TextView, Slider, Button: Btn } = useComponents()
      const [count, setCount] = useState(1)
      return h(Stack, { className: 'panel-stack' }, [
        h(Row, { key: 'r', justify: 'between' }, [
          h(TextView, { key: 't' }, '共 ' + count),
          h(Spacer, { key: 's' }),
          h(Btn, { key: 'b', onPress: () => setCount(1) }, '复位')
        ]),
        h(Divider, { key: 'd' }),
        h(Grid, { key: 'g', columns: 2, gap: 'xs' }, h(Box, { padding: 'sm' }, h(Slider, {
          value: count,
          onChange: (n: number) => setCount(n)
        })))
      ])
    }
    const components = { Panel: { component: Panel, contract: { content: 'none', props: {} } }, Slider: slider('A'), Button } as const
    const runtime = createIntelligentMD({ components })
    const session = runtime.open({ format, documentId: 'panel' })
    session.append(format === 'mdx' ? '<Panel />' : '::panel\n::')
    session.finish()
    const { root, render } = mountSession(t, session, { ui: { Text: 'strong' } })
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
    act(() => {
      sends[0]([4])
    })
    assert.equal(root.querySelector('output')?.textContent, 'A[4]')
    const reset = root.querySelector('button')!
    act(() => {
      runtime.replaceComponents({ ...components, Slider: slider('B') })
      sends[0]([7])
    })
    assert.equal(root.querySelector('output')?.textContent, 'B[4]')
    assert.equal(root.querySelector('button'), reset)
    act(() => {
      sends[sends.length - 1]([6])
    })
    render({ ui: { Text: 'em' } })
    assert.equal(root.querySelector('em')?.textContent, '共 6')
    act(() => {
      reset.click()
    })
    assert.equal(root.querySelector('output')?.textContent, 'B[1]')
    assert.equal(mounts, 1)
    assert.deepEqual(session.getSnapshot().state, {})
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    assert.equal(runtime.generatePrompt({ format }), prompt)
  })
}

test('a missing private control fails locally and retries with the host library', t => {
  const runtime = createIntelligentMD({ components: { FunctionPlot: functionPlotView(), Slider: 'input', Button } })
  const session = runtime.open({ documentId: 'local-failure', format: 'mdx' })
  session.append('<FunctionPlot curves={[{"expression":"x"}]} />\n\n## 后文')
  session.finish()
  const { root, render } = mountSession(t, session, { ui: { Text } })
  assert.equal(root.querySelector('h2')?.textContent, '后文')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')
  assert.deepEqual(session.getSnapshot().diagnostics.map(d => d.code), ['RENDER_FAILED'])
  render({ ui: { Text, Plot: () => h('canvas') } })
  act(() => {
    root.querySelector('button')!.click()
  })
  assert.ok(root.querySelector('figure canvas'))
  assert.equal(root.querySelector('button')?.textContent, '复位')
  assert.deepEqual(session.getSnapshot().diagnostics, [])
})

test('private and local overrides stay inside their own React renderer without remounting on parent re-render', t => {
  let headingMounts = 0
  function TrackedHeading({ children }: { children?: ReactNode }) {
    useEffect(() => {
      headingMounts++
    }, [])
    return h('h3', null, children)
  }
  function Panel() {
    const [, setTick] = useState(0)
    const { Button: Btn, Text: TextView } = useComponents()
    const { Text: Heading } = useComponents({ Text: TrackedHeading })
    return h(
      'section',
      null,
      h(Heading, null, '标题'),
      h(TextView, null, '内容'),
      h(Btn, { onPress: () => setTick(n => n + 1) }, '内部按钮')
    )
  }
  const runtime = createIntelligentMD({
    layouts: false,
    components: { Button, Panel: { component: Panel, contract: { content: 'none', props: {} } } }
  })
  function renderView(id: string, ui: UILibrary) {
    const session = runtime.open({ documentId: id, format: 'mdx' })
    session.append('<Panel />\n\n<Button>\n外部按钮\n</Button>')
    session.finish()
    return mountSession(t, session, { ui }).root
  }
  const first = renderView('one', { Text: 'span', Button: { component: 'a', events: { press: 'click' } } })
  const second = renderView('two', { Text: 'em' })
  assert.equal(first.querySelector('section a')?.textContent, '内部按钮')
  assert.equal(second.querySelector('section .host-button')?.textContent, '内部按钮')
  assert.equal(first.querySelector('section span')?.textContent, '内容')
  assert.equal(second.querySelector('section em')?.textContent, '内容')
  for (const root of [first, second]) {
    assert.equal(root.querySelector('h3')?.textContent, '标题')
    assert.equal(root.querySelector('[data-imd-component=Button] .host-button')?.textContent, '外部按钮')
  }
  const beforeMounts = headingMounts
  act(() => {
    second.querySelector<HTMLButtonElement>('section .host-button')!.click()
  })
  assert.equal(headingMounts, beforeMounts)
})

test('Map uses the host canvas, status and buttons, dropping stale ready notifications after retry', async t => {
  const attempts: Array<{ signal: AbortSignal; ready: (api: unknown) => void; fail: () => void }> = []
  function HostMapCanvas(props: Record<string, unknown>) {
    const signal = props.signal as AbortSignal
    if (!attempts.some(a => a.signal === signal)) {
      attempts.push({
        signal,
        ready: props.onLoaded as (api: unknown) => void,
        fail: props.onFailure as () => void
      })
    }
    return h('div', { className: 'host-canvas' }, String(props.level))
  }
  const MapReg = mapView({
    Button,
    Text,
    MapCanvas: { component: HostMapCanvas, props: { zoom: 'level' }, events: { ready: 'loaded' } }
  })
  const runtime = createIntelligentMD({ components: { Map: MapReg }, services: { geocode: () => ({ lat: 30, lng: 120 }) } })
  const { root, session } = mountDoc(t, runtime, '<Map place="杭州" bind="zoom" id="trip" />')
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
  act(() => {
    attempts[0].fail()
  })
  assert.equal(attempts[0].signal.aborted, true)
  const retry = root.querySelector<HTMLButtonElement>('.host-button')!
  assert.equal(retry.textContent, '重试地图')
  act(() => {
    retry.click()
  })
  act(() => {
    attempts[0].ready(controller)
  })
  assert.equal(listeners, 0)
  act(() => {
    attempts[1].ready({ ...controller, panTo: undefined })
  })
  assert.equal(attempts[1].signal.aborted, true)
  assert.equal(listeners, 0)
  assert.equal(pans, 0)
  assert.ok(session.getSnapshot().diagnostics.some(d => d.code === 'RENDER_FAILED'))
  act(() => {
    root.querySelector<HTMLButtonElement>('.host-button')!.click()
  })
  await act(async () => {
    attempts[2].ready(controller)
    attempts[1].fail()
    await tick()
  })
  assert.equal(root.querySelector('.host-text')?.textContent, '杭州')
  assert.equal(zoom, 9)
  assert.equal(pans, 1)
  assert.equal(listeners, 1)
  act(() => {
    zoom = 11
    notify()
  })
  assert.equal(session.getSnapshot().state.zoom, 11)
  assert.equal(root.querySelector('.host-canvas')?.textContent, '11')
  assert.deepEqual(session.getSnapshot().diagnostics, [])
  act(() => {
    session.dispose()
  })
  assert.equal(listeners, 0)
  assert.equal(attempts[2].signal.aborted, true)
})

function createMockAdapter(): MapAdapter & {
  zoom: number
  destroyed: number
  pans: number
  bounds: number
  listeners: number
  changed: () => void
} {
  return {
    zoom: 8,
    destroyed: 0,
    pans: 0,
    bounds: 0,
    listeners: 0,
    changed() {},
    getZoom() { return this.zoom },
    setZoom(z: number) {
      this.zoom = z
      this.changed()
    },
    panTo() { this.pans++ },
    fitBounds() {
      this.bounds++
      this.zoom = 6
    },
    onZoomEnd(fn: () => void) {
      this.listeners++
      this.changed = fn
      return () => {
        this.listeners--
      }
    },
    resize() {},
    destroy() { this.destroyed++ }
  }
}

function mountMap(
  t: TestContext,
  create: (() => MapAdapter | Promise<MapAdapter>) | null,
  services: Services = {},
  extra = '',
  bindingFallback?: 'snap' | 'keep' | 'strict'
) {
  const runtime = createIntelligentMD({
    components: {
      Map: { ...mapContract, fallback: mapFallback, component: create && createMapView(create) },
      Slider: 'input',
      Button: { component: 'button', events: { press: 'click' } }
    },
    services,
    bindingFallback
  })
  const session = runtime.open({ documentId: 'map', format: 'mdx', initialState: { zoom: 8 } })
  session.append('<Map id="map" bind="zoom" place="杭州" />\n\n' + extra)
  session.finish()
  const { root } = mountSession(t, session)
  t.after(() => {
    width = 320
    assert.equal(observers, 0)
  })
  return { session, root }
}

test('React createMapView waits for dimensions, replays resize during async init and destroys late SDKs', async t => {
  width = 0
  const instance = createMockAdapter()
  let resizes = 0
  instance.resize = () => {
    resizes++
  }
  let resolve!: (value: MapAdapter) => void
  let started = 0
  const { session } = mountMap(t, () => new Promise<MapAdapter>(done => {
    started++
    resolve = done
  }))
  assert.equal(started, 0)
  width = 250
  resize()
  resize()
  assert.equal(started, 1)
  await act(async () => {
    resolve(instance)
    await tick()
  })
  assert.equal(resizes, 1)
  act(() => {
    session.dispose()
    session.dispose()
  })
  assert.equal(instance.destroyed, 1)
  assert.equal(instance.listeners, 0)
})

test('React createMapView snaps invalid zoom back, clamps peer max in snap mode, and handles fitBounds', async t => {
  const instance = createMockAdapter()
  const bounds = (lat: number) => '<Button action="map.fitBounds" args={{"southWest":{"lat":' + lat
    + ',"lng":120},"northEast":{"lat":31,"lng":121}}}>\n范围\n</Button>'
  const { session, root } = mountMap(t, () => instance, {}, ['<Slider bind="zoom" max={12} />', bounds(32), bounds(30)].join('\n\n'))
  await act(async () => {
    await tick()
  })
  for (const zoom of [NaN, 21, 3.5]) {
    act(() => {
      instance.setZoom(zoom)
    })
    assert.equal(instance.zoom, 8)
    assert.equal(session.getSnapshot().state.zoom, 8)
  }
  await act(async () => {
    instance.setZoom(13)
    await Promise.resolve()
  })
  assert.equal(session.getSnapshot().state.zoom, 12)
  assert.equal(instance.zoom, 12)
  assert.equal(session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'), false)
  await act(async () => {
    instance.setZoom(14)
    await Promise.resolve()
  })
  assert.equal(session.getSnapshot().state.zoom, 12)
  assert.equal(instance.zoom, 12)

  const buttons = root.querySelectorAll('button')
  act(() => {
    buttons[0].click()
  })
  assert.equal(instance.bounds, 0)
  act(() => {
    buttons[1].click()
  })
  assert.equal(instance.bounds, 1)
  assert.equal(session.getSnapshot().state.zoom, 6)
})

test('React createMapView strict bindingFallback rejects peer-exceeding zoom and snaps back', async t => {
  const strictInst = createMockAdapter()
  const strictMounted = mountMap(t, () => strictInst, {}, '<Slider bind="zoom" max={12} />', 'strict')
  await act(async () => {
    await tick()
  })
  act(() => {
    strictInst.setZoom(13)
  })
  assert.equal(strictInst.zoom, 8)
  assert.equal(strictMounted.session.getSnapshot().state.zoom, 8)
  assert.ok(strictMounted.session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'))
})

test('React createMapView recovers cleanly under React StrictMode and enables flyTo actions', async t => {
  const created: Array<ReturnType<typeof createMockAdapter>> = []
  const runtime = createIntelligentMD({
    components: {
      Map: {
        ...mapContract,
        fallback: mapFallback,
        component: createMapView(() => {
          const item = createMockAdapter()
          created.push(item)
          return item
        })
      },
      Button: { component: 'button', events: { press: 'onClick' } }
    },
    services: { geocode: () => ({ lat: 30.25, lng: 120.15 }) }
  })
  const session = runtime.open({ documentId: 'strict-map', format: 'mdx', initialState: { zoom: 9 } })
  session.append('<Map id="m" place="杭州" bind="zoom" />\n\n<Button action="m.flyTo" args={{"place":"西湖"}}>\n定位\n</Button>')
  session.finish()
  const rootEl = document.body.appendChild(document.createElement('div'))
  const reactRoot = createRoot(rootEl, { onCaughtError: () => {} })
  t.after(() => {
    act(() => {
      reactRoot.unmount()
    })
    rootEl.remove()
    session.dispose()
    assert.equal(observers, 0)
  })
  await act(async () => {
    reactRoot.render(h(StrictMode, null, h(IntelligentMarkdown, { session })))
    await tick()
  })
  const live = created[created.length - 1]
  assert.ok(live)
  assert.equal(live.destroyed, 0)
  assert.equal(live.pans, 1)
  assert.equal(rootEl.querySelector('[role=status]')?.textContent, '杭州')
  const btn = rootEl.querySelector<HTMLButtonElement>('button')!
  assert.equal(btn.disabled, false)
  await act(async () => {
    btn.click()
    await tick()
  })
  assert.equal(live.pans, 2)
  assert.equal(rootEl.querySelector('[role=status]')?.textContent, '西湖')
})

test('React draws an MDC point without geocoding and pans without changing zoom', async t => {
  const drawings: MapDrawing[] = []
  const pans: unknown[] = []
  const runtime = createIntelligentMD({ components: {
    Map: { ...mapContract, component: createMapView(() => ({
      ...createMockAdapter(),
      setDrawing(drawing) { drawings.push(drawing) },
      panTo(point) { pans.push(point) }
    })) }
  } })
  const session = runtime.open({ documentId: 'poi', format: 'mdc', initialState: { zoom: 11 } })
  session.append('::map{bind="zoom" :markers=\'[{"label":"西湖","lat":30.25,"lng":120.14}]\'}\n::')
  session.finish()
  mountSession(t, session)
  await act(tick)
  assert.deepEqual(drawings, [{ markers: [{ label: '西湖', lat: 30.25, lng: 120.14 }], routes: [] }])
  assert.deepEqual(pans, [{ lat: 30.25, lng: 120.14 }])
  assert.equal(session.getSnapshot().state.zoom, 11)
  assert.deepEqual(session.getSnapshot().diagnostics, [])
})
