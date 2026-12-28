import { createLeafletMap } from '@intelligent-md/map/leaflet'
import { lake, places } from './places.ts'

export const leafletMap = createLeafletMap({ lat: 30.26, lng: 120.16 }, (map, L) => {
  L.polygon(lake,
    { color: '#2185a0', fillOpacity: 0.5 }).addTo(map)
  for (const [label, p] of places) {
    L.circleMarker(p, { radius: 5, color: '#176153' }).addTo(map).bindTooltip(label, { permanent: true, direction: label === '杭州' ? 'top' : 'bottom' })
  }
})
