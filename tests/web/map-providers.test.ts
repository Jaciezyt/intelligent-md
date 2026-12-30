import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { createAMap, createAppleMap, createGoogleMap, createMapboxMap, type MapAdapter } from '@intelligent-md/map/providers'

const { window } = new JSDOM()
after(() => window.close())
const el = window.document.createElement('div')
Object.defineProperties(el, { clientWidth: { value: 512 }, clientHeight: { value: 256 } })
const center = { lat: 30, lng: 120 }
const destination = { lat: 31, lng: 122 }
const bounds = { southWest: center, northEast: destination }

function checkDrawing(map: MapAdapter) {
  const label = '<b>West Lake</b>'
  const drawing = { markers: [{ ...center, label }], routes: [{ points: [center, destination] }] }
  assert.ok(map.setDrawing)
  map.setDrawing(drawing)
  const marker = el.querySelector('.imd-map-marker')
  assert.equal(marker?.textContent, label)
  assert.equal(marker?.getAttribute('transform'), 'translate(120 30)')
  assert.equal(el.querySelector('.imd-map-route polyline')?.getAttribute('points'), '120,30 122,31')
  assert.equal(el.querySelector('b'), null)
  map.setDrawing({ markers: [], routes: [] })
  assert.equal(el.querySelector('.imd-map-drawing'), null)
  map.setDrawing(drawing)
  map.setDrawing(drawing)
  assert.equal(el.querySelectorAll('.imd-map-drawing').length, 1)
}

test('cancellation skips pending SDK construction and prevents a new load with an aborted signal', async () => {
  let loads = 0
  const create = createGoogleMap({
    center,
    async load() {
      loads++
      return {
        get Map(): never {
          return assert.fail('Cancelled SDK must not be used')
        }
      }
    }
  })
  const controller = new AbortController()
  const pending = create(el, 8, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await assert.rejects(create(el, 8, controller.signal), { name: 'AbortError' })
  assert.equal(loads, 1)
})

test('Google Maps keeps lat/lng literals, reports settled zoom and releases the listener and container', async () => {
  let idle: (() => void) | undefined
  const log: unknown[] = []
  class GoogleMap {
    zoom?: number
    constructor(container: HTMLElement, options: object) {
      assert.equal(container, el)
      container.append('map')
      log.push(options)
    }
    getZoom() { return this.zoom }
    setZoom(value: number) { this.zoom = value }
    panTo(point: object) { log.push(point) }
    fitBounds(value: object) { log.push(value) }
    addListener(event: string, fn: () => void) {
      assert.equal(event, 'idle')
      idle = fn
      return { remove() {
        idle = undefined
      } }
    }
    unbindAll() { log.push('unbind') }
  }
  class OverlayView {
    onAdd() {}
    onRemove() {}
    draw() {}
    getProjection() {
      return { fromLatLngToContainerPixel: ({ lat, lng }: typeof center) => ({ x: lng, y: lat }) }
    }
    setMap(map: object | null) {
      if (map) this.draw()
      else this.onRemove()
    }
  }
  const load = async () => ({
    Map: GoogleMap,
    OverlayView,
    event: { trigger(_: object, event: string) { log.push(event) } }
  })
  const create = createGoogleMap({ center, mapId: 'basic', load })
  const map = await create(el, 8)
  assert.equal(map.getZoom(), 8)
  checkDrawing(map)
  map.panTo(destination)
  map.fitBounds(bounds)
  const stop = map.onZoomEnd(() => log.push(map.getZoom()))
  map.setZoom(12)
  idle!()
  map.resize()
  map.destroy()
  stop()
  map.destroy()
  assert.equal(el.textContent, '')
  assert.equal(idle, undefined)
  assert.deepEqual(log, [
    { center, zoom: 8, minZoom: 0, maxZoom: 18, mapId: 'basic' },
    destination, { south: 30, west: 120, north: 31, east: 122 }, 12, 'resize', 'unbind'
  ])
})

class ZoomMap {
  zoom = 8
  listeners = new Map<string, () => void>()
  log: unknown[] = []
  getZoom() { return this.zoom }
  setZoom(value: number) {
    this.zoom = value
    this.listeners.get('zoomend')?.()
  }
  setCenter(point: number[]) { this.log.push(point) }
  resize() { this.log.push('resize') }
  on(event: string, fn: () => void) {
    this.listeners.set(event, fn)
  }
  off(event: string, fn: () => void) {
    assert.equal(this.listeners.get(event), fn)
    assert.ok(this.listeners.delete(event))
  }
}

test('Mapbox GL uses instance credentials, longitude first, integer zoom and independent subscriptions', async () => {
  class MapboxMap extends ZoomMap {
    static instance: MapboxMap
    constructor(options: object) {
      super()
      MapboxMap.instance = this
      this.log.push(options)
    }
    project([x, y]: number[]) { return { x, y } }
    fitBounds(value: number[][], options: object) { this.log.push(value, options) }
    remove() { this.log.push('remove') }
  }
  const load = () => ({ Map: MapboxMap })
  await assert.rejects(createMapboxMap({ center, load, accessToken: ' ' })(el, 8), /access token/)
  const create = createMapboxMap({ center, load, accessToken: 'public', style: 'custom' })
  const map = await create(el, 8)
  const instance = MapboxMap.instance
  checkDrawing(map)
  const zooms: number[] = []
  const stop = map.onZoomEnd(() => zooms.push(map.getZoom()))
  instance.setZoom(9.7)
  stop()
  stop()
  map.setZoom(12)
  assert.equal(instance.zoom, 12)
  assert.deepEqual(zooms, [10])
  map.onZoomEnd(() => {})
  map.panTo(destination)
  map.fitBounds(bounds)
  map.resize()
  map.destroy()
  assert.equal(instance.listeners.size, 0)
  assert.equal(el.querySelector('.imd-map-drawing'), null)
  assert.deepEqual(instance.log, [
    { container: el, center: [120, 30], zoom: 8, minZoom: 0, maxZoom: 18, trackResize: false, accessToken: 'public', style: 'custom' },
    [122, 31], [[120, 30], [122, 31]], { animate: false }, 'resize', 'remove'
  ])
})

test('AMap uses its own Bounds, minimum zoom and GCJ-02 coordinates as provided', async () => {
  class Bounds {
    corners: number[][]
    constructor(...points: number[][]) { this.corners = points }
  }
  class GaodeMap extends ZoomMap {
    static instance: GaodeMap
    constructor(container: HTMLElement, options: object) {
      super()
      assert.equal(container, el)
      GaodeMap.instance = this
      this.log.push(options)
    }
    lngLatToContainer([x, y]: number[]) { return { x, y } }
    setBounds(value: object, immediate: boolean) { this.log.push(value, immediate) }
    destroy() { this.log.push('destroy') }
  }
  const create = createAMap({ center, mapStyle: 'style', load: () => ({ Map: GaodeMap, Bounds }) })
  const map = await create(el, 0)
  const instance = GaodeMap.instance
  checkDrawing(map)
  map.onZoomEnd(() => {})
  map.setZoom(1)
  assert.equal(map.getZoom(), 2)
  map.panTo(destination)
  map.fitBounds(bounds)
  map.resize()
  map.destroy()
  assert.equal(instance.listeners.size, 0)
  assert.equal(el.querySelector('.imd-map-drawing'), null)
  assert.deepEqual(instance.log, [
    { center: [120, 30], zoom: 2, zooms: [2, 18], resizeEnable: true, mapStyle: 'style' },
    [122, 31], new Bounds([120, 30], [122, 31]), true, 'resize', 'destroy'
  ])
})

test('MapKit projects corners, keeps the current center on zoom and reads back region changes', async () => {
  class Coordinate {
    latitude: number
    longitude: number
    x: number
    y: number
    constructor(lat: number, lng: number) {
      this.latitude = lat
      this.longitude = lng
      this.x = lng / 256
      this.y = 1 - lat / 256
    }
    toMapPoint() { return this }
  }
  class MapRect {
    origin: { x: number; y: number }
    size: { width: number; height: number }
    constructor(x: number, y: number, width: number, height: number) {
      this.origin = { x, y }
      this.size = { width, height }
    }
  }
  class AppleMap extends EventTarget {
    static instance: AppleMap
    center = new Coordinate(30, 120)
    visibleMapRect: MapRect
    destroyed = false
    constructor(container: HTMLElement, options: { visibleMapRect: MapRect }) {
      super()
      assert.equal(container, el)
      AppleMap.instance = this
      this.visibleMapRect = options.visibleMapRect
    }
    convertCoordinateToPointOnPage(p: Coordinate) { return { x: p.longitude, y: p.latitude } }
    destroy() { this.destroyed = true }
  }
  const create = createAppleMap({ center, load: () => ({ Coordinate, MapRect, Map: AppleMap }) })
  const map = await create(el, 8)
  const instance = AppleMap.instance
  checkDrawing(map)
  assert.equal(map.getZoom(), 8)
  assert.deepEqual(instance.visibleMapRect, new MapRect(119 / 256, 225.5 / 256, 2 / 256, 1 / 256))
  map.panTo(destination)
  map.setZoom(9)
  assert.equal(map.getZoom(), 9)
  assert.deepEqual(instance.visibleMapRect, new MapRect(121.5 / 256, 224.75 / 256, 1 / 256, 0.5 / 256))
  const zooms: number[] = []
  map.onZoomEnd(() => zooms.push(map.getZoom()))
  map.fitBounds(bounds)
  assert.deepEqual(instance.visibleMapRect, new MapRect(120 / 256, 225 / 256, 2 / 256, 1 / 256))
  instance.dispatchEvent(new Event('region-change-end'))
  map.destroy()
  instance.dispatchEvent(new Event('region-change-end'))
  assert.deepEqual(zooms, [8])
  assert.ok(instance.destroyed)
  assert.equal(el.querySelector('.imd-map-drawing'), null)
})
