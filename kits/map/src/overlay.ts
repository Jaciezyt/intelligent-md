import type { MapAdapter } from './adapter.ts'
import type { MapColor, MapDrawing, Point } from './contract.ts'

export type Pixel = { x: number; y: number }
type Project = (point: Point) => Pixel | null
type Projection = { project: Project; prepare?(): void; disconnect(): void }

const colors: Record<MapColor, string> = {
  blue: '#1d5bd7',
  green: '#047857',
  red: '#cf3434',
  orange: '#c65a08',
  purple: '#7e3acb'
}

function svg<K extends keyof SVGElementTagNameMap>(parent: Element, name: K, attributes: Record<string, string>) {
  const node = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  parent.append(node)
  return node
}

type Box = Pixel & { halfWidth: number }

// Try each side of the pin in document order. Keep the pin accessible even
// when no label position fits between its neighbors at the current zoom.
function placeLabel(text: SVGTextElement, point: Pixel, halfWidth: number, occupied: Box[], size: { width: number; height: number }) {
  const side = halfWidth + 11
  for (const [dx, dy] of [[0, -21], [0, 21], [side, 0], [-side, 0]]) {
    const x = point.x + dx
    const y = point.y + dy
    if (x < halfWidth || x + halfWidth > size.width || y < 10 || y + 10 > size.height) continue
    if (occupied.some(b => Math.abs(x - b.x) < b.halfWidth + halfWidth && Math.abs(y - b.y) < 20)) continue
    occupied.push({ x, y, halfWidth })
    text.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')')
    text.style.display = ''
    return
  }
  text.style.display = 'none'
}

// Build once per document change. Panning and zooming update only coordinates.
// All text is literal and all paint values come from the local palette.
function render(root: SVGSVGElement, drawing: MapDrawing) {
  root.replaceChildren()
  const routes = drawing.routes.map(route => {
    const group = svg(root, 'g', { class: 'imd-map-route', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
    const halo = svg(group, 'polyline', { stroke: '#fff', 'stroke-width': '7' })
    const line = svg(group, 'polyline', { stroke: colors[route.color ?? 'blue'], 'stroke-width': '4' })
    return (project: Project) => {
      const pixels = route.points.map(project)
      const path = pixels.every((p): p is Pixel => !!p && Number.isFinite(p.x) && Number.isFinite(p.y))
        ? pixels.map(p => p.x + ',' + p.y).join(' ')
        : ''
      halo.setAttribute('points', path)
      line.setAttribute('points', path)
    }
  })
  const markers = drawing.markers.map(({ label, color, lat, lng }) => {
    const pin = svg(root, 'g', { class: 'imd-map-marker', role: 'img', 'aria-label': label ?? [lat, lng].join(', ') })
    svg(pin, 'circle', { r: '7', fill: colors[color ?? 'red'], stroke: '#fff', 'stroke-width': '2.5' })
    let text: SVGTextElement | undefined
    if (label) {
      text = svg(pin, 'text', {
        'dominant-baseline': 'central',
        'text-anchor': 'middle',
        'font-size': '13',
        'font-weight': '600',
        'paint-order': 'stroke',
        stroke: '#fff',
        'stroke-linejoin': 'round',
        'stroke-width': '4',
        fill: '#162538'
      })
      text.textContent = label
    }
    return { pin, text, point: { lat, lng } }
  })
  const widths = markers.map(({ text }) => (text?.getComputedTextLength?.() ?? 0) / 2 + 4)
  return (project: Project) => {
    const size = { width: root.clientWidth, height: root.clientHeight }
    const occupied: Box[] = []
    const pixels = markers.map(({ point }) => project(point))
    for (const route of routes) route(project)
    markers.forEach(({ pin }, i) => {
      const p = pixels[i]
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        pin.style.display = 'none'
        return
      }
      pin.style.display = ''
      pin.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')')
      occupied.push({ x: p.x, y: p.y, halfWidth: 10 })
    })
    markers.forEach(({ text }, i) => {
      const p = pixels[i]
      if (text && p && Number.isFinite(p.x) && Number.isFinite(p.y)) placeLabel(text, p, widths[i], occupied, size)
    })
  }
}

// Each SDK supplies its own projection and camera events. No overlay or
// listeners are allocated on maps without markers or routes.
export function withDrawing(el: HTMLElement, adapter: MapAdapter, connect: (refresh: () => void) => Projection): MapAdapter {
  let root: SVGSVGElement | undefined
  let projection: Projection | undefined
  let update: ReturnType<typeof render> | undefined
  function refresh() {
    if (!projection || !update) return
    projection.prepare?.()
    update(projection.project)
  }
  function clear() {
    update = undefined
    root?.remove()
    root = undefined
    projection?.disconnect()
    projection = undefined
  }
  return {
    ...adapter,
    setDrawing(drawing) {
      if (!drawing.markers.length && !drawing.routes.length) return clear()
      projection ??= connect(refresh)
      root ??= svg(el, 'svg', {
        class: 'imd-map-drawing',
        width: '100%',
        height: '100%',
        style: 'position:absolute;inset:0;z-index:450;overflow:hidden;pointer-events:none'
      })
      update = render(root, drawing)
      refresh()
    },
    resize() {
      adapter.resize()
      refresh()
    },
    destroy() {
      try {
        clear()
      } finally {
        adapter.destroy()
      }
    }
  }
}
