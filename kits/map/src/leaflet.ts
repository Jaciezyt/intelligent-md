import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { withDrawing } from './overlay.ts'
import type { MapAdapter } from './adapter.ts'
import type { Point } from './contract.ts'

export function createLeafletMap(center: Point, setup: (map: L.Map, leaflet: typeof L) => void) {
  return (el: HTMLElement, zoom: number): MapAdapter => {
    const map = L.map(el, { minZoom: 0, maxZoom: 18, zoomAnimation: false, fadeAnimation: false, zoomSnap: 1, trackResize: false, inertia: false, attributionControl: false })
    function update() {
      const p = map.getCenter()
      el.dataset.center = [p.lat, p.lng].join(',')
      el.dataset.zoom = String(map.getZoom())
      el.dataset.width = String(map.getSize().x)
    }
    try {
      map.on('moveend', update).setView(center, zoom)
      setup(map, L)
    } catch (error) {
      map.remove()
      throw error
    }
    return withDrawing(el, {
      getZoom: () => map.getZoom(),
      setZoom(value) { map.setZoom(value) },
      panTo(p) { map.panTo(p, { animate: false }) },
      fitBounds({ southWest, northEast }) {
        map.fitBounds([[southWest.lat, southWest.lng], [northEast.lat, northEast.lng]], { animate: false })
      },
      resize() {
        map.invalidateSize({ pan: false })
        update()
      },
      onZoomEnd(fn) {
        map.on('zoomend', fn)
        return () => {
          map.off('zoomend', fn)
        }
      },
      destroy() {
        map.off('moveend', update)
        map.remove()
      }
    }, refresh => {
      map.on('move zoom', refresh)
      return {
        project: point => map.latLngToContainerPoint(point),
        disconnect: () => map.off('move zoom', refresh)
      }
    })
  }
}

type TileOptions = { tileUrl?: string; attribution?: string }

export function addOpenStreetMap(map: L.Map, options: TileOptions = {}) {
  if (!map.attributionControl) L.control.attribution({ prefix: false }).addTo(map)
  return L.tileLayer(options.tileUrl ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: options.attribution ?? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map)
}

export function createOpenStreetMap(center: Point, options?: TileOptions) {
  return createLeafletMap(center, map => addOpenStreetMap(map, options))
}
