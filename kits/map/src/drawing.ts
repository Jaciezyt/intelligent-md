import type { MapController } from './adapter.ts'
import type { MapDrawing, MapProps, Point } from './contract.ts'

// Padding leaves room for marker labels and handles horizontal/vertical lines.
function frame(map: MapController, points: Point[]) {
  const lat = points.map(p => p.lat)
  const lng = points.map(p => p.lng)
  const south = Math.min(...lat)
  const north = Math.max(...lat)
  const west = Math.min(...lng)
  const east = Math.max(...lng)
  if (south === north && west === east) {
    map.panTo({ lat: south, lng: west })
    return
  }
  const dy = Math.max(0.00001, (north - south) * 0.2)
  const dx = Math.max(0.00001, (east - west) * 0.2)
  map.fitBounds({
    southWest: { lat: Math.max(-90, south - dy), lng: Math.max(-180, west - dx) },
    northEast: { lat: Math.min(90, north + dy), lng: Math.min(180, east + dx) }
  })
}

// Runtime snapshots may clone arrays even when only zoom changed. Never reset
// the reader's viewport until the document actually changes its drawing.
export function createDrawingSync() {
  let previous: MapController | undefined
  let key = ''
  return (map: MapController, props: MapProps, readZoom: (instance: MapController) => void) => {
    if (!map.setDrawing) return
    const drawing: MapDrawing = { markers: props.markers ?? [], routes: props.routes ?? [] }
    const empty = !drawing.markers.length && !drawing.routes.length
    if (empty && previous !== map) return
    const next = JSON.stringify(drawing)
    if (previous === map && key === next) return
    previous = map
    key = next
    map.setDrawing(drawing)
    if (props.place || empty) return
    frame(map, [...drawing.markers, ...drawing.routes.flatMap(route => route.points)])
    readZoom(map)
  }
}
