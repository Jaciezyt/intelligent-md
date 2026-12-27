type Fn = (x: number) => number
export type Bounds = { xMin: number; xMax: number; yMin?: number; yMax?: number }
export const formatNumber = (n: number) => Number.isFinite(n) ? String(+n.toPrecision(5)) : '未定义'

export function ticks(min: number, max: number, count: number) {
  const target = (max - min) / count
  const scale = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 2.5, 5, 10].find(k => k * scale >= target)! * scale
  const first = Math.ceil(min / step - 1e-9)
  return Array.from({ length: count + 1 }, (_, i) => +((first + i) * step).toPrecision(12))
    .filter(n => n >= min && n <= max)
}

function autoBounds(values: number[]) {
  if (!values.length) return [-1, 1]
  values.sort((a, b) => a - b)
  // Keep isolated spikes near poles from flattening the rest of the graph.
  const edge = Math.floor(values.length * 0.03)
  const lo = values[edge]
  const hi = values[values.length - 1 - edge]
  const span = hi - lo
  const bottom = span ? Math.max(values[0], lo - span) : values[0]
  const top = span ? Math.min(values[values.length - 1], hi + span) : values[values.length - 1]
  const pad = (top - bottom) * 0.11 || Math.max(1, Math.abs(top) * 0.2)
  return [bottom - pad, top + pad]
}

const usable = (n: number) => Number.isFinite(n) && Math.abs(n) < 1e100
const validSpan = (min: number, max: number) => max - min > Math.max(1, Math.abs(min), Math.abs(max)) * 1e-12

export function samplePlot(functions: Fn[], bounds: Bounds, width: number, height: number) {
  const { xMin, xMax } = bounds
  if (!validSpan(xMin, xMax)) return
  const steps = Math.max(256, Math.min(1024, Math.ceil(width / 2) * 2))
  const xAt = (i: number) => xMin + (xMax - xMin) * (i / steps)
  const samples = functions.map(f => Array.from({ length: steps + 1 }, (_, i) => f(xAt(i))))
  const [low, high] = autoBounds(samples.flat().filter(usable))
  const yMin = bounds.yMin ?? low
  const yMax = bounds.yMax ?? high
  if (!validSpan(yMin, yMax)) return
  const X = (x: number) => width * ((x - xMin) / (xMax - xMin))
  const Y = (y: number) => height * ((yMax - y) / (yMax - yMin))

  const paths = samples.map((ys, index) => {
    let d = ''
    let connected = false
    const pixel = (n: number) => +n.toFixed(2)
    for (let i = 1; i <= steps; i++) {
      const a = ys[i - 1]
      const b = ys[i]
      const start = Y(a)
      const end = Y(b)
      if (!usable(a) || !usable(b) || Math.max(start, end) < 0 || Math.min(start, end) > height) {
        connected = false
        continue
      }
      // A finite sample on each side of a pole/jump does not establish
      // continuity. Check the midpoint before drawing a steep segment.
      if (Math.abs(end - start) > 3) {
        const mid = functions[index](xAt(i - 0.5))
        if (!usable(mid) || Math.abs(Y(mid) - (start + end) / 2) > 1.5) {
          connected = false
          continue
        }
      }
      const at = (t: number) => pixel(width * (i - 1 + t) / steps) + ',' + pixel(start + t * (end - start))
      const clip = (y: number) => (Math.max(0, Math.min(height, y)) - start) / (end - start)
      if (!connected) d += 'M' + at(start < 0 || start > height ? clip(start) : 0)
      connected = end >= 0 && end <= height
      d += 'L' + at(connected ? 1 : clip(end))
    }
    return d
  })
  return { X, Y, paths, yMin, yMax }
}
