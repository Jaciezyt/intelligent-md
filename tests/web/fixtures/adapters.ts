import type { MapAdapter } from '@intelligent-md/map'

export { places } from '../../../playground/places.ts'

export function localMap(el: HTMLElement, zoom: number): MapAdapter {
  let position = { lat: 30.26, lng: 120.16 }
  let changed = () => {}
  const output = document.createElement('div')
  const control = (offset: number) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = offset > 0 ? '放大' : '缩小'
    button.onclick = () => {
      zoom = Math.max(0, Math.min(18, zoom + offset))
      draw()
      changed()
    }
    return button
  }
  el.classList.add('local-map')
  el.replaceChildren(output, control(-1), control(1))
  function draw() {
    el.dataset.zoom = String(zoom)
    el.dataset.center = [position.lat, position.lng].join(',')
    output.textContent = '中心 ' + el.dataset.center + ' · 缩放 ' + zoom
  }
  draw()
  return {
    getZoom: () => zoom,
    setZoom(value) {
      zoom = value
      draw()
    },
    panTo(p) {
      position = p
      draw()
    },
    fitBounds({ southWest: sw, northEast: ne }) {
      position = { lat: (sw.lat + ne.lat) / 2, lng: (sw.lng + ne.lng) / 2 }
      zoom = Math.max(0, Math.min(18, Math.floor(Math.log2(180 / Math.max(ne.lat - sw.lat, ne.lng - sw.lng)))))
      draw()
      changed()
    },
    resize() { el.dataset.width = String(el.clientWidth) },
    onZoomEnd(fn) {
      changed = fn
      return () => {
        changed = () => {}
      }
    },
    destroy() { el.replaceChildren() }
  }
}
