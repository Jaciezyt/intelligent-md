import {
  createElement as h,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { mathText } from '@intelligent-md/react'
import { compileExpression } from './expression.ts'
import { formatNumber, samplePlot, ticks } from './plot.ts'

export type Curve = { expression: string; label?: string }
export type Parameter = { name: string; min: number; max: number; value: number; step?: number }
export type PlotProps = {
  curves: readonly Curve[]
  xMin: number
  xMax: number
  yMin?: number
  yMax?: number
  cursor: number
  values: Readonly<Record<string, number>>
  onCursorChange?: (value: number) => void
}

// Keep the same series color for the curve, cursor point and numeric readout.
const colors = ['#62abff', '#41d5a0', '#f6b554', '#ce92ff']
  .map((fallback, i) => `var(--imd-plot-curve-${i + 1}, ${fallback})`)
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const LEFT = 46
const RIGHT = 19
const TOP = 16

function formatCurveReadout(valid: boolean, path: string, y: number): string {
  if (!valid) return '表达式不支持'
  if (!path) return '当前范围无曲线'
  return formatNumber(y)
}

function curveLabel(curve: Curve): string {
  if (curve.label) return curve.label
  return /^\s*(y|f\s*\(\s*x\s*\))\s*=/.test(curve.expression) ? curve.expression : 'y = ' + curve.expression
}

function renderGridLine(key: string, coords: readonly [number, number, number, number], axis: boolean) {
  const [x1, y1, x2, y2] = coords
  const stroke = axis ? 'var(--imd-plot-axis, #858d9b)' : 'var(--imd-plot-grid, #ffffff19)'
  return h('line', { key, x1, y1, x2, y2, stroke })
}

type SvgRenderInput = {
  width: number
  plotWidth: number
  height: number
  props: { curves: readonly Curve[]; xMin: number; xMax: number; cursor: number }
  data: NonNullable<ReturnType<typeof samplePlot>>
  compiled: Array<ReturnType<typeof compileExpression> | undefined>
  ys: number[]
  onPointer: (event: ReactPointerEvent<SVGSVGElement>) => void
  onKey: (event: ReactKeyboardEvent<SVGSVGElement>) => void
}

function renderSvgPlot({ width, plotWidth: w, height: hgt, props: p, data, compiled, ys, onPointer, onKey }: SvgRenderInput) {
  const { X, Y, paths, yMin, yMax } = data
  const x = p.cursor
  const labels = p.curves.map(curveLabel)
  const ariaValueText = ['x = ' + formatNumber(x), ...ys.map((y, i) => labels[i] + '，值为 ' + formatNumber(y))].join('，')
  return h(
    Fragment,
    null,
    h('svg', {
      viewBox: [0, 0, width, TOP + hgt + 30].join(' '),
      role: 'slider',
      tabIndex: 0,
      'aria-label': '取点横坐标',
      'aria-valuemin': p.xMin,
      'aria-valuemax': p.xMax,
      'aria-valuenow': x,
      'aria-valuetext': ariaValueText,
      onPointerMove: onPointer,
      onPointerDown: onPointer,
      onKeyDown: onKey
    }, h('g', { transform: `translate(${LEFT} ${TOP})` }, [
      ...ticks(yMin, yMax, 6).map(n => h(
        Fragment,
        { key: 'y:' + n },
        renderGridLine('yl:' + n, [0, Y(n), w, Y(n)], n === 0),
        h('text', { key: 'yt:' + n, x: -9, y: Y(n) + 4, textAnchor: 'end' }, formatNumber(n))
      )),
      ...ticks(p.xMin, p.xMax, Math.max(2, Math.floor(w / (w < 350 ? 36 : 46)))).map(n => h(
        Fragment,
        { key: 'x:' + n },
        renderGridLine('xl:' + n, [X(n), 0, X(n), hgt], n === 0),
        h('text', { key: 'xt:' + n, x: X(n), y: hgt + 21, textAnchor: 'middle' }, formatNumber(n))
      )),
      ...paths.map((d, i) => d ? h('path', {
        key: 'p:' + i,
        d,
        fill: 'none',
        stroke: colors[i],
        strokeWidth: 2.6,
        strokeLinejoin: 'round',
        strokeLinecap: 'round'
      }) : null),
      h('line', { key: 'cursor', x1: X(x), x2: X(x), y1: 0, y2: hgt, stroke: 'var(--imd-plot-cursor, #e2e7ef97)', strokeDasharray: '4 4' }),
      ...ys.map((y, i) => y >= yMin && y <= yMax ? h('circle', {
        key: 'c:' + i,
        cx: X(x),
        cy: Y(y),
        r: 5.5,
        stroke: 'var(--imd-plot-surface, #191b1e)',
        strokeWidth: 2.5,
        fill: colors[i]
      }) : null)
    ])),
    h('div', { className: 'if-values' }, [
      h('span', { key: 'x' }, 'x = ' + formatNumber(x)),
      ...p.curves.map((_, i) => h('div', { key: 'v:' + i, style: { color: colors[i] } }, [
        h('span', { key: 'l' }, mathText(labels[i])),
        h('output', { key: 'o', 'aria-label': '函数值' }, formatCurveReadout(Boolean(compiled[i]), paths[i], ys[i]))
      ]))
    ])
  )
}

export function Plot(p: PlotProps) {
  const chart = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    if (!chart.current || typeof ResizeObserver === 'undefined') return
    const resize = new ResizeObserver(([entry]) => {
      setWidth(Math.max(180, Math.round(entry.contentRect.width)))
    })
    resize.observe(chart.current)
    return () => resize.disconnect()
  }, [])

  const values = useMemo(() => new Map(Object.entries(p.values)), [p.values])
  const paramSignature = useMemo(() => Object.keys(p.values).sort().join(','), [p.values])
  const compiled = useMemo(() => {
    const names = paramSignature ? paramSignature.split(',') : []
    return p.curves.map(curve => {
      try {
        return compileExpression(curve.expression, names)
      } catch {
        return undefined
      }
    })
  }, [p.curves, paramSignature])

  const plotWidth = width - LEFT - RIGHT
  const height = clamp(Math.round(width * 0.47), 216, 324)
  const { xMin, xMax, yMin, yMax } = p
  const data = useMemo(
    () => samplePlot(compiled.map(fn => x => fn?.(x, values) ?? NaN), { xMin, xMax, yMin, yMax }, plotWidth, height),
    [compiled, values, xMin, xMax, yMin, yMax, plotWidth, height]
  )

  const onPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType !== 'mouse' && event.type === 'pointermove' && !event.buttons) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = ((event.clientX - rect.left) * width / rect.width - LEFT) / plotWidth
    p.onCursorChange?.(clamp(+(xMin + ratio * (xMax - xMin)).toPrecision(10), xMin, xMax))
  }
  const onKey = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    const step = (xMax - xMin) / (event.shiftKey ? 20 : 200)
    const next = { ArrowLeft: p.cursor - step, ArrowRight: p.cursor + step, ArrowDown: p.cursor - step, ArrowUp: p.cursor + step, Home: xMin, End: xMax }
    if (!Object.hasOwn(next, event.key)) return
    event.preventDefault()
    p.onCursorChange?.(clamp(+next[event.key as keyof typeof next].toPrecision(12), xMin, xMax))
  }

  if (!data) return h('p', { role: 'status' }, '请检查函数图的坐标范围，上限应大于下限。')
  const ys = compiled.map(fn => fn?.(p.cursor, values) ?? NaN)
  return h('div', { ref: chart }, renderSvgPlot({ width, plotWidth, height, props: p, data, compiled, ys, onPointer, onKey }))
}
