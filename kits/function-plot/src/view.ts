import { defineComponent, h, ref, shallowRef, watch, type Component, type PropType } from 'vue'
import { mathText, useComponents, type UIComponent, type UILibrary } from '@intelligent-md/vue'
import { functionPlotContract, parameterNames } from './contract.ts'

export type Curve = { expression: string; label?: string }
export type Parameter = { name: string; min: number; max: number; value: number; step?: number }
export type PlotProps = {
  curves: readonly Curve[]
  xMin: number;
  xMax: number;
  yMin?: number;
  yMax?: number
  cursor: number
  values: Readonly<Record<string, number>>
}

function checkOverrides(overrides: UILibrary) {
  for (const [name, value] of Object.entries(overrides)) {
    if (!value || (typeof value === 'object' && 'component' in value && !value.component)) {
      throw new TypeError('Missing view component: ' + name)
    }
  }
}

function required(components: Readonly<Record<string, Component>>, names: readonly string[]) {
  for (const name of names) {
    if (!components[name]) throw new TypeError('Missing view component: ' + name)
  }
  return components
}

// The plot provider owns expression evaluation, drawing and pointer/keyboard input.
const names = ['Plot', 'Slider', 'Button', 'Text'] as const
export function functionPlotView(parts: Partial<Record<typeof names[number], UIComponent>> = {}) {
  checkOverrides(parts)
  const component = defineComponent({
    name: 'FunctionPlot',
    inheritAttrs: false,
    props: {
      title: String,
      curves: { type: Array as PropType<Curve[]>, required: true },
      parameters: { type: Array as PropType<Parameter[]>, default: () => [] },
      xMin: { type: Number, default: -5 },
      xMax: { type: Number, default: 5 },
      yMin: Number,
      yMax: Number,
      cursor: Number
    },
    setup(p) {
      const controls = useComponents(parts)
      const defaults = () => Object.freeze(Object.fromEntries(p.parameters.map(v => [v.name, v.value])))
      const initialX = () => Math.min(p.xMax, Math.max(p.xMin, p.cursor ?? (p.xMin + p.xMax) / 2))
      const cursor = ref(initialX())
      const values = shallowRef(defaults())
      watch(() => [p.xMin, p.xMax] as const, ([min, max]) => {
        if (min < max) cursor.value = Math.min(max, Math.max(min, cursor.value))
      })
      watch(() => p.parameters, next => {
        const current = values.value
        const merged: Record<string, number> = {}
        for (const param of next) {
          const existing = current[param.name]
          merged[param.name] = typeof existing === 'number' && existing >= param.min && existing <= param.max
            ? existing : param.value
        }
        values.value = Object.freeze(merged)
      })
      function reset() {
        cursor.value = initialX()
        values.value = defaults()
      }
      function cursorChange(x: unknown) {
        if (typeof x === 'number' && x >= p.xMin && x <= p.xMax) cursor.value = x
      }
      return () => {
        const { Plot, Slider, Button, Text } = required(controls, names)
        const uniqueNames = new Set(p.parameters.map(v => v.name))
        if (uniqueNames.size !== p.parameters.length || p.parameters.some(v =>
          !parameterNames.includes(v.name) || v.min >= v.max || v.value < v.min || v.value > v.max
          || (v.step !== undefined && v.step <= 0))) {
          return h(Text, { role: 'status' }, () => '请检查参数名、取值范围与步长。')
        }
        if (p.xMin >= p.xMax || (p.yMin !== undefined && p.yMax !== undefined && p.yMin >= p.yMax)) {
          return h(Text, { role: 'status' }, () => '请检查函数图的坐标范围，上限应大于下限。')
        }
        const data: PlotProps = {
          curves: p.curves,
          xMin: p.xMin,
          xMax: p.xMax,
          yMin: p.yMin,
          yMax: p.yMax,
          cursor: cursor.value,
          values: values.value
        }
        return h('figure', { class: 'imd-function' }, [
          h('figcaption', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
            h(Text, null, () => p.title ? mathText(p.title) : '函数图像'),
            h(Button, { onPress: reset }, () => '复位')
          ]),
          h(Plot, { ...data, onCursorChange: cursorChange }),
          ...p.parameters.map(({ name, min, max, step }) => h(Slider, {
            key: name,
            label: name,
            min,
            max,
            step,
            value: values.value[name],
            onChange(value: unknown) {
              if (typeof value === 'number' && value >= min && value <= max) {
                values.value = Object.freeze({ ...values.value, [name]: value })
              }
            }
          }))
        ])
      }
    }
  })
  return { ...functionPlotContract, component }
}
