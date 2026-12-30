import { defineComponent, h, ref, shallowRef, watch, type Component, type ComputedRef, type PropType } from 'vue'
import { mathText, useComponents, useStreaming, type UIComponent, type UILibrary } from '@intelligent-md/vue'
import { functionPlotContract, parameterNames, type FunctionPlotLabels } from './contract.ts'
import { compileExpression } from './expression.ts'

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

function isValidParam(v: Partial<Parameter>): v is Parameter {
  return typeof v.name === 'string' && parameterNames.includes(v.name)
    && typeof v.min === 'number' && typeof v.max === 'number' && typeof v.value === 'number'
    && v.min < v.max && v.value >= v.min && v.value <= v.max
    && (v.step === undefined || v.step > 0)
}

function validatePlotInput(p: { parameters: Parameter[]; xMin: number; xMax: number; yMin?: number; yMax?: number }): string | undefined {
  const uniqueNames = new Set(p.parameters.map(v => v.name))
  if (uniqueNames.size !== p.parameters.length || p.parameters.some(v => !isValidParam(v))) {
    return '请检查参数名、取值范围与步长。'
  }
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

function readyParameters(list: readonly Partial<Parameter>[]): Parameter[] {
  const seen = new Set<string>()
  const result: Parameter[] = []
  for (const item of list) {
    if (isValidParam(item) && !seen.has(item.name)) {
      seen.add(item.name)
      result.push(item)
    }
  }
  return result
}

function canCompile(expression: string, names: readonly string[]): boolean {
  try {
    compileExpression(expression, names)
    return true
  } catch {
    return false
  }
}

function readyCurves(list: readonly Partial<Curve>[], values: Readonly<Record<string, number>>): Curve[] {
  const names = Object.keys(values)
  return list.filter((c): c is Curve =>
    typeof c.expression === 'string' && c.expression.length > 0 && canCompile(c.expression, names))
}

function usePlotState(
  p: { parameters: Parameter[]; xMin: number; xMax: number; cursor?: number },
  streaming: ComputedRef<boolean>
) {
  const defaults = () => Object.freeze(Object.fromEntries(readyParameters(p.parameters).map(v => [v.name, v.value])))
  const initialX = () => Math.min(p.xMax, Math.max(p.xMin, p.cursor ?? (p.xMin + p.xMax) / 2))
  const cursor = ref(initialX())
  const values = shallowRef(defaults())
  let cursorTouched = false

  watch(() => [p.xMin, p.xMax, p.cursor] as const, ([min, max]) => {
    if (min >= max) return
    cursor.value = !cursorTouched && streaming.value ? initialX() : Math.min(max, Math.max(min, cursor.value))
  })
  watch(() => p.parameters, next => {
    values.value = mergeParameters(readyParameters(next), values.value)
  })

  return {
    cursor,
    values,
    reset() {
      cursorTouched = false
      cursor.value = initialX()
      values.value = defaults()
    },
    cursorChange(x: unknown) {
      if (typeof x === 'number' && x >= p.xMin && x <= p.xMax) {
        cursorTouched = true
        cursor.value = x
      }
    },
    updateParam(param: Parameter, value: unknown) {
      if (typeof value === 'number' && value >= param.min && value <= param.max) {
        values.value = Object.freeze({ ...values.value, [param.name]: value })
      }
    }
  }
}

const plotSkeletonStyle = {
  height: 'calc(clamp(216px, 47cqi, 324px) + 46px)',
  borderRadius: '12px',
  margin: '10px 0',
  background: 'color-mix(in srgb, currentColor 10%, transparent)'
} as const

const paramRowStyle = {
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '12px'
} as const

// The plot provider owns expression evaluation, drawing and pointer/keyboard input.
const names = ['Plot', 'Slider', 'Button', 'Text'] as const
export type FunctionPlotParts = Partial<Record<typeof names[number] | 'NumberField', UIComponent>>

function renderParameter(
  param: Parameter,
  value: number,
  onChange: (value: unknown) => void,
  controls: { Slider: Component; NumberField?: Component },
  labels?: FunctionPlotLabels
) {
  const { Slider, NumberField } = controls
  const range = { min: param.min, max: param.max, step: param.step, value, onChange }
  if (!NumberField) {
    return h(Slider, { key: param.name, label: labels?.parameter?.(param.name) ?? param.name, ...range })
  }
  return h('div', { key: param.name, class: 'if-param', style: paramRowStyle }, [
    h('span', { class: 'if-param-label' }, param.name),
    h(Slider, { class: 'if-param-slider', label: labels?.parameter?.(param.name) ?? 'Parameter ' + param.name, ...range }),
    h(NumberField, { class: 'if-param-number', label: labels?.parameterInput?.(param.name) ?? 'Input ' + param.name, ...range })
  ])
}

export function functionPlotView(parts: FunctionPlotParts = {}, labels?: FunctionPlotLabels) {
  checkOverrides(parts)
  const component = defineComponent({
    name: 'FunctionPlot',
    inheritAttrs: false,
    props: {
      title: String,
      curves: { type: Array as PropType<Curve[]>, default: () => [] },
      parameters: { type: Array as PropType<Parameter[]>, default: () => [] },
      xMin: { type: Number, default: -5 },
      xMax: { type: Number, default: 5 },
      yMin: Number,
      yMax: Number,
      cursor: Number
    },
    setup(p) {
      const controls = useComponents(parts)
      const streaming = useStreaming()
      const state = usePlotState(p, streaming)
      return () => {
        const { Plot, Slider, Button, Text } = required(controls, names)
        const NumberField = controls.NumberField
        const isStreaming = streaming.value
        const error = isStreaming ? undefined : validatePlotInput(p)
        if (error) return h(Text, { role: 'status' }, () => error)
        const params = isStreaming ? readyParameters(p.parameters) : p.parameters
        const boundsValid = p.xMin < p.xMax && (p.yMin === undefined || p.yMax === undefined || p.yMin < p.yMax)
        const curves = isStreaming ? readyCurves(p.curves, state.values.value) : p.curves
        const canDraw = boundsValid && curves.length > 0
        const data: PlotProps = {
          curves,
          xMin: p.xMin,
          xMax: p.xMax,
          yMin: p.yMin,
          yMax: p.yMax,
          cursor: state.cursor.value,
          values: state.values.value
        }
        return h('figure', { class: 'imd-function', style: { containerType: 'inline-size' } }, [
          h('figcaption', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
            p.title || !isStreaming
              ? h(Text, null, () => p.title ? mathText(p.title) : '函数图像')
              : h(Text, null, () => h('span', { class: 'imd-skel imd-skel-text', style: { width: '9em' } })),
            h(Button, {
              onPress: state.reset,
              disabled: isStreaming,
              style: isStreaming ? { visibility: 'hidden' } : undefined
            }, () => '复位')
          ]),
          canDraw
            ? h(Plot, { ...data, onCursorChange: state.cursorChange })
            : h('div', [
              h('div', { class: 'imd-skel imd-skel-plot', role: 'status', 'aria-busy': 'true', style: plotSkeletonStyle }),
              h('div', { class: 'if-values', 'aria-hidden': 'true' }, [
                h('span', [h('span', { class: 'imd-skel imd-skel-text', style: { width: '4.5em' } })]),
                h('div', [
                  h('span', [h('span', { class: 'imd-skel imd-skel-text', style: { width: '7em' } })]),
                  h('output', [h('span', { class: 'imd-skel imd-skel-text', style: { width: '2.5em' } })])
                ])
              ])
            ]),
          ...params.map(param => renderParameter(
            param,
            state.values.value[param.name] ?? param.value,
            value => state.updateParam(param, value),
            { Slider, NumberField },
            labels
          ))
        ])
      }
    }
  })
  return { ...functionPlotContract, component }
}
