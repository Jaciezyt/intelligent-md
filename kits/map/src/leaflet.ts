import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { MapAdapter, Point } from './canvas.ts'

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
    return {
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
    }
  }
}
