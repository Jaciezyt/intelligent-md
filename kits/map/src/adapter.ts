import type { Bounds, MapDrawing, Point } from './contract.ts'

export type MapController = {
  getZoom(): number
  setZoom(value: number): void
  panTo(point: Point): void
  fitBounds(bounds: Bounds): void
  setDrawing?(drawing: MapDrawing): void
  onZoomEnd(listener: () => void): () => void
}

export type MapAdapter = MapController & {
  resize(): void
  destroy(): void
}

export type MapFactory = (container: HTMLElement, zoom: number, signal?: AbortSignal) => MapAdapter | Promise<MapAdapter>

export type MapCanvasProps = {
  zoom: number
  signal: AbortSignal
  onReady?: (instance: MapAdapter) => void
  onFailure?: () => void
}

// The canvas can unmount before its parent aborts (including React StrictMode).
// Give every mount its own signal so late SDK loads cannot reuse a live container.
export function mountMap(el: HTMLElement, create: MapFactory, props: () => MapCanvasProps) {
  const { signal } = props()
  if (signal.aborted) return
  const lifetime = new AbortController()
  let observer: ResizeObserver | undefined
  let map: MapAdapter | undefined
  let starting = false
  let pendingResize = false
  function dispose() {
    if (lifetime.signal.aborted) return
    lifetime.abort()
    observer?.disconnect()
    signal.removeEventListener('abort', dispose)
    try {
      map?.destroy()
    } catch { /* A failed SDK must not interrupt session teardown. */ }
  }
  async function measure() {
    if (lifetime.signal.aborted || !el.clientWidth || !el.clientHeight) return
    if (starting) {
      pendingResize = true
      return
    }
    try {
      if (map) {
        map.resize()
        return
      }
      starting = true
      const instance = await create(el, props().zoom, lifetime.signal)
      if (lifetime.signal.aborted) {
        instance.destroy()
        return
      }
      map = instance
      if (pendingResize) instance.resize()
      props().onReady?.(instance)
    } catch {
      if (!lifetime.signal.aborted) props().onFailure?.()
    } finally {
      starting = false
    }
  }
  signal.addEventListener('abort', dispose, { once: true })
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(el)
  }
  void measure()
  return dispose
}
