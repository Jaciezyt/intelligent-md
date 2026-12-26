import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { MapAdapter } from '@intelligent-md/components/map'
import { places } from './adapters.ts'

export function leafletMap(el: HTMLElement, zoom: number): MapAdapter {
  const map = L.map(el, { minZoom: 0, maxZoom: 18, zoomAnimation: false, fadeAnimation: false,
    zoomSnap: 1, trackResize: false, inertia: false, attributionControl: false })
  function update() {
    const p = map.getCenter()
    el.dataset.center = [p.lat, p.lng].join(',')
    el.dataset.zoom = String(map.getZoom())
    el.dataset.width = String(map.getSize().x)
  }
  try {
    map.on('moveend', update).setView([30.26, 120.16], zoom)
    L.polygon([[30.265, 120.13], [30.26, 120.151], [30.235, 120.15], [30.23, 120.13], [30.25, 120.12]],
      { color: '#2185a0', fillOpacity: 0.5 }).addTo(map)
    for (const [label, p] of places) {
      L.circleMarker(p, { radius: 5, color: '#176153' }).addTo(map).bindTooltip(label, { permanent: true, direction: label === '杭州' ? 'top' : 'bottom' })
    }
  } catch (error) { map.remove(); throw error }
  return {
    getZoom: () => map.getZoom(),
    setZoom(value) { map.setZoom(value) },
    panTo(p) { map.panTo(p, { animate: false }) },
    fitBounds({ southWest, northEast }) {
      map.fitBounds([[southWest.lat, southWest.lng], [northEast.lat, northEast.lng]], { animate: false })
    },
    resize() { map.invalidateSize({ pan: false }); update() },
    onZoomEnd(fn) { map.on('zoomend', fn); return () => { map.off('zoomend', fn) } },
    destroy() { map.off('moveend', update); map.remove() }
  }
}
