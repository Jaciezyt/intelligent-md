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

function validatePlotInput(p: { parameters: Parameter[]; xMin: number; xMax: number; yMin?: number; yMax?: number }): string | undefined {
  const uniqueNames = new Set(p.parameters.map(v => v.name))
  const invalidParam = uniqueNames.size !== p.parameters.length || p.parameters.some(v =>
    !parameterNames.includes(v.name) || v.min >= v.max || v.value < v.min || v.value > v.max
    || (v.step !== undefined && v.step <= 0))
  if (invalidParam) return '请检查参数名、取值范围与步长。'
  if (p.xMin >= p.xMax || (p.yMin !== undefined && p.yMax !== undefined && p.yMin >= p.yMax)) {
    return '请检查函数图的坐标范围，上限应大于下限。'
  }
  return undefined
}

function mergeParameters(next: Parameter[], current: Readonly<Record<string, number>>): Readonly<Record<string, number>> {
  const merged: Record<string, number> = {}
  for (const param of next) {
    const existing = current[param.name]
    merged[param.name] = typeof existing === 'number' && existing >= param.min && existing <= param.max
      ? existing : param.value
  }
  return Object.freeze(merged)
}

function usePlotState(p: { parameters: Parameter[]; xMin: number; xMax: number; cursor?: number }) {
  const defaults = () => Object.freeze(Object.fromEntries(p.parameters.map(v => [v.name, v.value])))
  const initialX = () => Math.min(p.xMax, Math.max(p.xMin, p.cursor ?? (p.xMin + p.xMax) / 2))
  const cursor = ref(initialX())
  const values = shallowRef(defaults())

  watch(() => [p.xMin, p.xMax] as const, ([min, max]) => {
    if (min < max) cursor.value = Math.min(max, Math.max(min, cursor.value))
  })
  watch(() => p.parameters, next => {
    values.value = mergeParameters(next, values.value)
  })

  return {
    cursor,
    values,
    reset() {
      cursor.value = initialX()
      values.value = defaults()
    },
    cursorChange(x: unknown) {
      if (typeof x === 'number' && x >= p.xMin && x <= p.xMax) cursor.value = x
    },
    updateParam(param: Parameter, value: unknown) {
      if (typeof value === 'number' && value >= param.min && value <= param.max) {
        values.value = Object.freeze({ ...values.value, [param.name]: value })
      }
    }
  }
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
      const state = usePlotState(p)
      return () => {
        const { Plot, Slider, Button, Text } = required(controls, names)
        const error = validatePlotInput(p)
        if (error) return h(Text, { role: 'status' }, () => error)
        const data: PlotProps = {
          curves: p.curves,
          xMin: p.xMin,
          xMax: p.xMax,
          yMin: p.yMin,
          yMax: p.yMax,
          cursor: state.cursor.value,
          values: state.values.value
        }
        return h('figure', { class: 'imd-function' }, [
          h('figcaption', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
            h(Text, null, () => p.title ? mathText(p.title) : '函数图像'),
            h(Button, { onPress: state.reset }, () => '复位')
          ]),
          h(Plot, { ...data, onCursorChange: state.cursorChange }),
          ...p.parameters.map(param => h(Slider, {
            key: param.name,
            label: param.name,
            min: param.min,
            max: param.max,
            step: param.step,
            value: state.values.value[param.name],
            onChange: (value: unknown) => state.updateParam(param, value)
          }))
        ])
      }
    }
  })
  return { ...functionPlotContract, component }
}
