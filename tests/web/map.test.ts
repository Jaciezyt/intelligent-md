import assert from 'node:assert/strict'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import { createIntelligentMD, type BindingFallback, type Services } from '@intelligent-md/runtime'
import type { MapAdapter, MapFactory } from '@intelligent-md/map'
import { mapContract, mapFallback, type MapDrawing } from '@intelligent-md/map/contract'
import type { RendererMessages } from '@intelligent-md/vue'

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
Object.assign(globalThis, { window, document, Element, HTMLElement, SVGElement, Node, Event, ResizeObserver: Observer })
after(() => window.close())
const { createApp, defineComponent, h, nextTick, shallowRef } = await import('vue')
const { IntelligentMarkdown } = await import('@intelligent-md/vue')
const { createMapView } = await import('@intelligent-md/map')
const tick = () => new Promise<void>(resolve => setImmediate(resolve))

function adapter() {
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

function mount(t: TestContext, create: MapFactory | null, services: Services = {}, extra = '', attrs = 'place="杭州"', bindingFallback?: BindingFallback) {
  let authorized = true
  const runtime = createIntelligentMD({ components: {
    Map: { ...mapContract, fallback: mapFallback, component: create && createMapView(create) },
    Slider: 'input',
    Button: { component: 'button', events: { press: 'click' } }
  }, services, authorize: () => authorized, bindingFallback })
  const session = runtime.open({ documentId: 'map', format: 'mdx', initialState: { zoom: 8 } })
  session.append('<Map id="map" bind="zoom" ' + attrs + ' />\n\n' + extra)
  session.finish()
  const root = document.createElement('div')
  const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
  app.mount(root)
  t.after(() => {
    session.dispose()
    app.unmount()
    width = 320
    assert.equal(observers, 0)
  })
  return { session, root, runtime, allow(value: boolean) {
    authorized = value
    runtime.refreshPermissions()
  } }
}

test('wait for dimensions, replay resize during async init, clean up late SDK and ignore repeated disposal', async t => {
  width = 0
  const instance = adapter()
  let resizes = 0
  instance.resize = () => {
    resizes++
  }
  let resolve!: (value: MapAdapter) => void
  let started = 0
  const { session } = mount(t, () => new Promise<MapAdapter>(done => {
    started++
    resolve = done
  }))
  assert.equal(started, 0)
  width = 250
  resize()
  // A second resize while async create() is still pending must be replayed once mounted.
  resize()
  assert.equal(started, 1)
  resolve(instance)
  await tick()
  assert.equal(resizes, 1)
  session.dispose()
  session.dispose()
  assert.equal(instance.destroyed, 1)
  assert.equal(instance.listeners, 0)
})

test('retry after load failure aborts on disposal and destroys a late SDK instance immediately', async t => {
  const instance = adapter()
  let resolve!: (value: MapAdapter) => void
  let loads = 0
  let signal: AbortSignal | undefined
  const { root, session } = mount(t, (_el, _zoom, attempt) => {
    signal = attempt
    if (++loads === 1) throw new Error('SDK unavailable')
    return new Promise<MapAdapter>(done => {
      resolve = done
    })
  })
  await tick()
  assert.ok(root.textContent?.includes('重试地图'))
  assert.ok(signal?.aborted)
  root.querySelector('button')!.click()
  await tick()
  assert.equal(loads, 2)
  assert.equal(signal?.aborted, false)
  session.dispose()
  assert.ok(signal?.aborted)
  resolve(instance)
  await tick()
  assert.equal(instance.destroyed, 1)
  assert.equal(instance.listeners, 0)
})

test('invalid zoom snaps back, peer max clamps in snap mode, fitBounds reads the final value', async t => {
  const instance = adapter()
  const bounds = (lat: number) => '<Button action="map.fitBounds" args={{"southWest":{"lat":' + lat +
    ',"lng":120},"northEast":{"lat":31,"lng":121}}}>\n范围\n</Button>'
  const { session, root } = mount(t, () => instance, {}, ['<Slider bind="zoom" max={12} />', bounds(32), bounds(30)].join('\n\n'))
  await tick()
  for (const zoom of [NaN, 21, 3.5]) {
    instance.setZoom(zoom)
    assert.equal(instance.zoom, 8)
    assert.equal(session.getSnapshot().state.zoom, 8)
  }
  // Exceeding peer Slider max={12} clamps cleanly to 12 in default snap mode (and resyncs if already at 12)
  instance.setZoom(13)
  await nextTick()
  assert.equal(session.getSnapshot().state.zoom, 12)
  assert.equal(instance.zoom, 12)
  assert.equal(session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'), false)
  instance.setZoom(14)
  await nextTick()
  assert.equal(session.getSnapshot().state.zoom, 12)
  assert.equal(instance.zoom, 12)

  const buttons = root.querySelectorAll('button')
  buttons[0].click()
  assert.equal(instance.bounds, 0)
  buttons[1].click()
  assert.equal(instance.bounds, 1)
  assert.equal(session.getSnapshot().state.zoom, 6)
  await nextTick()
  instance.resize = () => {
    throw new Error()
  }
  resize()
  await tick()
  assert.equal(instance.destroyed, 1)
  assert.equal(instance.listeners, 0)
  assert.ok(root.textContent?.includes('重试地图'))
})

test('strict bindingFallback rejects peer-exceeding map zoom and snaps back', async t => {
  const strictInst = adapter()
  const strictMounted = mount(t, () => strictInst, {}, '<Slider bind="zoom" max={12} />', 'place="杭州"', 'strict')
  await tick()
  strictInst.setZoom(13)
  assert.equal(strictInst.zoom, 8)
  assert.equal(strictMounted.session.getSnapshot().state.zoom, 8)
  assert.ok(strictMounted.session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_EVENT'))
})

test('shorthand results, revocation and recovery do not move the map until an explicit retry', async t => {
  const instance = adapter()
  let queries = 0
  const { root, session, allow } = mount(t, () => instance, {
    geocode: () => ++queries === 1 ? { lat: 95, lng: 0 } : { lat: 30, lng: 120 }
  })
  await tick()
  assert.ok(session.getSnapshot().diagnostics.some(d => d.code === 'INVALID_RESULT'))
  allow(false)
  await tick()
  allow(true)
  await tick()
  assert.equal(queries, 1)
  assert.equal(instance.pans, 0)
  root.querySelector('button')!.click()
  await tick()
  assert.equal(queries, 2)
  assert.equal(instance.pans, 1)
  assert.deepEqual(session.getSnapshot().diagnostics, [])
})

test('no view without a place uses a readable placeholder', t => {
  const { root } = mount(t, null, {}, '', '')
  assert.equal(root.textContent, '地图不可用')
})

test('Vue renderer uses generic registration fallbacks without hardcoded component names', t => {
  const runtime = createIntelligentMD({
    layouts: false,
    components: {
      Map: { ...mapContract, component: null },
      Weather: {
        component: null,
        contract: { content: 'none', props: { city: { type: 'string' } } },
        fallback: props => typeof props.city === 'string' ? `天气：${props.city}` : '天气不可用'
      },
      Banner: {
        component: null,
        contract: { content: 'inline', props: {} },
        fallback: '横幅不可用'
      },
      BrokenFallback: {
        component: null,
        contract: { content: 'none', props: {} },
        fallback: () => { throw new Error('boom') }
      }
    }
  })
  const session = runtime.open({ documentId: 'fallback', format: 'mdx', initialState: { zoom: 8 } })
  session.append([
    '<Map bind="zoom" place="杭州" />',
    '<Weather city="苏州" />',
    '<Weather />',
    '<Banner>保留正文</Banner>',
    '<Banner />',
    '<BrokenFallback />'
  ].join('\n\n'))
  session.finish()
  const root = document.createElement('div')
  const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
  app.mount(root)
  t.after(() => {
    session.dispose()
    app.unmount()
  })
  const spans = Array.from(root.querySelectorAll('span[aria-disabled="true"]'), el => el.textContent)
  assert.deepEqual(spans, ['8', '天气：苏州', '天气不可用', '保留正文', '横幅不可用', 'BrokenFallback is unavailable'])
})

test('IntelligentMarkdown defaults to English fallback messages and reacts to messages overrides', async t => {
  const Crash = defineComponent({
    setup() {
      return () => {
        throw new Error('boom')
      }
    }
  })
  const runtime = createIntelligentMD({
    components: {
      Missing: { contract: { content: 'none', props: {} }, component: null },
      Crash: { contract: { content: 'none', props: {} }, component: Crash }
    }
  })
  const session = runtime.open({ documentId: 'messages', format: 'mdx' })
  session.append('<Missing />\n\n<Crash />')
  session.finish()
  const root = document.createElement('div')
  const messages = shallowRef<RendererMessages | undefined>(undefined)
  const app = createApp({ render: () => h(IntelligentMarkdown, { session, messages: messages.value }) })
  app.mount(root)
  t.after(() => {
    session.dispose()
    app.unmount()
  })
  await nextTick()
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing is unavailable')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'This control is temporarily unavailable.')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')

  messages.value = {
    componentUnavailable: name => `${name} unavailable (custom)`,
    controlUnavailable: name => `${name} failed`,
    retry: 'Try again'
  }
  await nextTick()
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing unavailable (custom)')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'Crash failed')
  assert.equal(root.querySelector('button')?.textContent, 'Try again')

  messages.value = {
    componentUnavailable: () => {
      throw new Error('bad')
    },
    controlUnavailable: () => {
      throw new Error('bad')
    }
  }
  await nextTick()
  assert.equal(root.querySelector('span[aria-disabled="true"]')?.textContent, 'Missing is unavailable')
  assert.equal(root.querySelector('[role="status"]')?.textContent, 'This control is temporarily unavailable.')
  assert.equal(root.querySelector('button')?.textContent, 'Retry')
})

test('a drawing without geocoding frames all points once, even for a horizontal route', async t => {
  const instance = adapter()
  const drawings: MapDrawing[] = []
  const map: MapAdapter = {
    ...instance,
    setDrawing(drawing) { drawings.push(drawing) },
    fitBounds({ southWest, northEast }) {
      assert.ok(southWest.lat < 30 && northEast.lat > 30)
      assert.ok(southWest.lng < 120 && northEast.lng > 123)
      instance.bounds++
      this.setZoom(7)
    }
  }
  const markers = [{ lat: 30, lng: 120, label: '西湖' }]
  const routes = [{ points: [{ lat: 30, lng: 121 }, { lat: 30, lng: 123 }] }]
  const attrs = 'markers={' + JSON.stringify(markers) + '} routes={' + JSON.stringify(routes) + '}'
  const { session } = mount(t, () => map, {}, '', attrs)
  await tick()
  assert.deepEqual(drawings, [{ markers, routes }])
  assert.equal(session.getSnapshot().state.zoom, 7)
  assert.equal(instance.bounds, 1)
  assert.deepEqual(session.getSnapshot().diagnostics, [])
})
