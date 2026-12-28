import { createElement as h, useEffect, useRef } from 'react'
import type { MapController } from './react.ts'

export type MapAdapter = MapController & {
  resize(): void
  destroy(): void
}

export type MapFactory = (container: HTMLElement, zoom: number) => MapAdapter | Promise<MapAdapter>

type MapCanvasProps = {
  zoom: number
  signal: AbortSignal
  onReady?: (instance: MapAdapter) => void
  onFailure?: () => void
}

export function createMapCanvas(create: MapFactory) {
  return function SdkMapCanvas({ zoom, signal, onReady, onFailure }: MapCanvasProps) {
    const root = useRef<HTMLDivElement | null>(null)
    const latest = useRef({ zoom, onReady, onFailure })
    latest.current = { zoom, onReady, onFailure }
    useEffect(() => {
      if (signal.aborted || !root.current) return
      const el = root.current
      let observer: ResizeObserver | undefined
      let map: MapAdapter | undefined
      let closed = false
      let starting = false
      let pendingResize = false
      function dispose() {
        if (closed) return
        closed = true
        observer?.disconnect()
        signal.removeEventListener('abort', dispose)
        try {
          map?.destroy()
        } catch { /* A failed SDK must not interrupt session teardown. */ }
      }
      async function measure() {
        if (closed || !el.clientWidth || !el.clientHeight) return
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
          const instance = await create(el, latest.current.zoom)
          if (closed) {
            instance.destroy()
            return
          }
          map = instance
          if (pendingResize) {
            pendingResize = false
            instance.resize()
          }
          latest.current.onReady?.(instance)
        } catch {
          if (!closed) latest.current.onFailure?.()
        } finally {
          starting = false
        }
      }
      signal.addEventListener('abort', dispose, { once: true })
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          void measure()
        })
        observer.observe(el)
      }
      void measure()
      return dispose
    }, [signal])
    return h('div', { ref: root, style: { height: '260px' }, 'aria-label': '行程地图' })
  }
}
