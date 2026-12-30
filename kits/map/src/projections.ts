import type { Point } from './contract.ts'
import type { Pixel } from './overlay.ts'

export type GoogleOverlay = {
  onAdd(): void
  onRemove(): void
  draw(): void
  getProjection(): { fromLatLngToContainerPixel(point: Point): Pixel | null }
  setMap(map: object | null): void
}

export function googleProjection(overlay: GoogleOverlay, map: object, refresh: () => void) {
  let projection: ReturnType<GoogleOverlay['getProjection']> | undefined
  overlay.onAdd = () => {}
  overlay.onRemove = () => {
    projection = undefined
  }
  overlay.draw = () => {
    projection = overlay.getProjection()
    refresh()
  }
  overlay.setMap(map)
  return {
    project: (p: Point) => projection?.fromLatLngToContainerPixel(p) ?? null,
    disconnect: () => overlay.setMap(null)
  }
}

type RegionEvent = 'region-change-start' | 'region-change-end'
export type RegionEvents = {
  addEventListener(event: RegionEvent, listener: () => void): void
  removeEventListener(event: RegionEvent, listener: () => void): void
}

// MapKit provides start/end events. Track intermediate frames while the map moves.
export function appleProjection(el: HTMLElement, map: RegionEvents, toPage: (point: Point) => Pixel, refresh: () => void) {
  const win = el.ownerDocument.defaultView!
  let frame: number | undefined
  let origin: Pixel
  function measure() {
    const rect = el.getBoundingClientRect()
    origin = { x: rect.left + win.scrollX + el.clientLeft, y: rect.top + win.scrollY + el.clientTop }
  }
  function draw() {
    refresh()
    frame = win.requestAnimationFrame(draw)
  }
  function start() {
    if (frame === undefined) draw()
  }
  function stop() {
    if (frame !== undefined) win.cancelAnimationFrame(frame)
    frame = undefined
  }
  function end() {
    stop()
    refresh()
  }
  map.addEventListener('region-change-start', start)
  map.addEventListener('region-change-end', end)
  return {
    prepare: measure,
    project(point: Point) {
      const pixel = toPage(point)
      return { x: pixel.x - origin.x, y: pixel.y - origin.y }
    },
    disconnect() {
      stop()
      map.removeEventListener('region-change-start', start)
      map.removeEventListener('region-change-end', end)
    }
  }
}
