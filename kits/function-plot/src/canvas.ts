import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue'
import { mathText } from '@intelligent-md/vue'
import type { Curve, PlotProps } from './view.ts'
import { compileExpression } from './expression.ts'
import { formatNumber, samplePlot, ticks } from './plot.ts'

const colors = ['#62abff', '#41d5a0', '#f6b554', '#ce92ff']
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export const Plot = defineComponent({
  name: 'SvgPlot',
  props: {
    curves: { type: Array as PropType<readonly Curve[]>, required: true },
    values: { type: Object as PropType<PlotProps['values']>, required: true },
    cursor: { type: Number, required: true },
    xMin: { type: Number, required: true },
    xMax: { type: Number, required: true },
    yMin: Number,
    yMax: Number
  },
  emits: ['cursorChange'],
  setup(p, { emit }) {
    const chart = ref<HTMLElement>()
    const width = ref(600)
    let resize: ResizeObserver | undefined
    onMounted(() => {
      if (!chart.value || typeof ResizeObserver === 'undefined') return
      resize = new ResizeObserver(([entry]) => {
        width.value = Math.max(180, Math.round(entry.contentRect.width))
      })
      resize.observe(chart.value)
    })
    onBeforeUnmount(() => resize?.disconnect())

    const values = computed(() => new Map(Object.entries(p.values)))
    const paramSignature = computed(() => Object.keys(p.values).sort().join(','))
    const compiled = computed(() => {
      const names = paramSignature.value ? paramSignature.value.split(',') : []
      return p.curves.map(curve => {
        try {
          return compileExpression(curve.expression, names)
        } catch {
          return undefined
        }
      })
    })
    const left = 46
    const right = 19
    const top = 16
    const plotWidth = computed(() => width.value - left - right)
    const height = computed(() => clamp(Math.round(width.value * 0.47), 216, 324))
    // Cursor updates reuse the sampled paths. Only coefficients and size
    // changes require recomputing the graph.
    const plot = computed(() => {
      const params = values.value
      return samplePlot(compiled.value.map(fn => x => fn?.(x, params) ?? NaN), p, plotWidth.value, height.value)
    })
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.type === 'pointermove' && !event.buttons) return
      const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
      if (rect.width <= 0) return
      const ratio = ((event.clientX - rect.left) * width.value / rect.width - left) / plotWidth.value
      emit('cursorChange', clamp(+(p.xMin + ratio * (p.xMax - p.xMin)).toPrecision(10), p.xMin, p.xMax))
    }
    function key(event: KeyboardEvent) {
      const step = (p.xMax - p.xMin) / (event.shiftKey ? 20 : 200)
      const next = { ArrowLeft: p.cursor - step, ArrowRight: p.cursor + step, ArrowDown: p.cursor - step, ArrowUp: p.cursor + step, Home: p.xMin, End: p.xMax }
      if (!Object.hasOwn(next, event.key)) return
      event.preventDefault()
      emit('cursorChange', clamp(+next[event.key as keyof typeof next].toPrecision(12), p.xMin, p.xMax))
    }
    return () => {
      const data = plot.value
      if (!data) return h('p', { role: 'status' }, '请检查函数图的坐标范围，上限应大于下限。')
      const { X, Y, paths, yMin, yMax } = data
      const w = plotWidth.value
      const hgt = height.value
      const x = p.cursor
      const ys = compiled.value.map(fn => fn?.(x, values.value) ?? NaN)
      const grid = (x1: number, y1: number, x2: number, y2: number, axis: boolean) =>
        h('line', { x1, y1, x2, y2, stroke: axis ? '#858d9b' : '#ffffff19' })
      const labels = p.curves.map(c => c.label || (/^\s*(y|f\s*\(\s*x\s*\))\s*=/i.test(c.expression)
        ? c.expression : 'y = ' + c.expression))
      return h('div', { ref: chart }, [
        h('svg', { viewBox: [0, 0, width.value, top + hgt + 30].join(' '), role: 'slider', tabindex: 0, 'aria-label': '取点横坐标', 'aria-valuemin': p.xMin, 'aria-valuemax': p.xMax, 'aria-valuenow': x, 'aria-valuetext': ['x = ' + formatNumber(x), ...ys.map((y, i) => labels[i] + '，值为 ' + formatNumber(y))].join('，'), onPointermove: move, onPointerdown: move, onKeydown: key }, h('g', { transform: 'translate(' + left + ' ' + top + ')' }, [
          ...ticks(yMin, yMax, 6).map(n => [
            grid(0, Y(n), w, Y(n), n === 0),
            h('text', { x: -9, y: Y(n) + 4, 'text-anchor': 'end' }, formatNumber(n))
          ]),
          ...ticks(p.xMin, p.xMax, Math.max(2, Math.floor(w / (w < 350 ? 36 : 46)))).map(n => [
            grid(X(n), 0, X(n), hgt, n === 0),
            h('text', { x: X(n), y: hgt + 21, 'text-anchor': 'middle' }, formatNumber(n))
          ]),
          ...paths.map((d, i) => d && h('path', { d, fill: 'none', stroke: colors[i], 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })),
          h('line', { x1: X(x), x2: X(x), y1: 0, y2: hgt, stroke: '#e2e7ef97', 'stroke-dasharray': '4 4' }),
          ...ys.map((y, i) => y >= yMin && y <= yMax && h('circle', {
            cx: X(x),
            cy: Y(y),
            r: 5.5,
            stroke: '#191b1e',
            'stroke-width': 2.5,
            fill: colors[i]
          }))
        ])),
        h('div', { class: 'if-values' }, [
          h('span', 'x = ' + formatNumber(x)),
          ...p.curves.map((curve, i) => h('div', { style: { color: colors[i] } }, [
            h('span', [mathText(labels[i])]),
            h('output', { 'aria-label': '函数值' }, !compiled.value[i] ? '表达式不支持' : !paths[i] ? '当前范围无曲线' : formatNumber(ys[i]))
          ]))
        ])
      ])
    }
  }
})
