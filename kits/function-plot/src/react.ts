import { createElement as h, useEffect, useRef, useState, type ComponentType } from 'react'
import { mathText, useComponents, useStreaming, type LocalComponentProps, type UIComponent, type UILibrary } from '@intelligent-md/react'
import { definePreset, scopePreset, type ExplicitRegistration, type Preset, type PresetScopeOptions } from '@intelligent-md/runtime'
import { expressionSyntax, functionPlotContract, functionPlotPreview, parameterNames, type FunctionPlotLabels } from './contract.ts'
import { compileExpression } from './expression.ts'
import { Plot, type Curve, type Parameter, type PlotProps } from './react-canvas.ts'

export { expressionSyntax, functionPlotContract, functionPlotPreview, parameterNames, Plot }
export type { Curve, FunctionPlotLabels, Parameter, PlotProps }

function checkOverrides(overrides: UILibrary) {
  for (const [name, value] of Object.entries(overrides)) {
    if (!value || (typeof value === 'object' && 'component' in value && !value.component)) {
      throw new TypeError('Missing view component: ' + name)
    }
  }
}

function required(components: Readonly<Record<string, ComponentType<LocalComponentProps>>>, names: readonly string[]) {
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
      ? existing
      : param.value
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

const plotSkeletonStyle = {
  height: 'calc(clamp(216px, 47cqi, 324px) + 46px)',
  borderRadius: '12px',
  margin: '10px 0',
  background: 'color-mix(in srgb, currentColor 10%, transparent)'
} as const

function PlotSkeleton() {
  return h('div', null, [
    h('div', { key: 'p', className: 'imd-skel imd-skel-plot', role: 'status', 'aria-busy': 'true', style: plotSkeletonStyle }),
    h('div', { key: 'v', className: 'if-values', 'aria-hidden': 'true' }, [
      h('span', { key: 'x' }, h('span', { className: 'imd-skel imd-skel-text', style: { width: '4.5em' } })),
      h('div', { key: 'y' }, [
        h('span', { key: 'l' }, h('span', { className: 'imd-skel imd-skel-text', style: { width: '7em' } })),
        h('output', { key: 'o' }, h('span', { className: 'imd-skel imd-skel-text', style: { width: '2.5em' } }))
      ])
    ])
  ])
}

type PlotStateInput = {
  parameters: Parameter[]
  xMin: number
  xMax: number
  cursor?: number
  streaming: boolean
}

function usePlotState({ parameters, xMin, xMax, cursor: initialCursor, streaming }: PlotStateInput) {
  const defaults = () => Object.freeze(Object.fromEntries(readyParameters(parameters).map(v => [v.name, v.value])))
  const initialX = () => Math.min(xMax, Math.max(xMin, initialCursor ?? (xMin + xMax) / 2))
  const [cursor, setCursor] = useState(initialX)
  const [values, setValues] = useState<Readonly<Record<string, number>>>(defaults)
  const cursorTouched = useRef(false)

  useEffect(() => {
    if (xMin >= xMax) return
    setCursor(prev => !cursorTouched.current && streaming
      ? Math.min(xMax, Math.max(xMin, initialCursor ?? (xMin + xMax) / 2))
      : Math.min(xMax, Math.max(xMin, prev)))
  }, [xMin, xMax, initialCursor, streaming])

  useEffect(() => {
    setValues(prev => mergeParameters(readyParameters(parameters), prev))
  }, [parameters])

  return {
    cursor,
    values,
    reset() {
      cursorTouched.current = false
      setCursor(initialX())
      setValues(defaults())
    },
    cursorChange(x: unknown) {
      if (typeof x === 'number' && x >= xMin && x <= xMax) {
        cursorTouched.current = true
        setCursor(x)
      }
    },
    updateParam(param: Parameter, value: unknown) {
      if (typeof value === 'number' && value >= param.min && value <= param.max) {
        setValues(prev => Object.freeze({ ...prev, [param.name]: value }))
      }
    }
  }
}

type FunctionPlotProps = {
  title?: string
  curves?: Curve[]
  parameters?: Parameter[]
  xMin?: number
  xMax?: number
  yMin?: number
  yMax?: number
  cursor?: number
}

const controlNames = ['Plot', 'Slider', 'Button', 'Text'] as const
export type FunctionPlotParts = Partial<Record<typeof controlNames[number] | 'NumberField', UIComponent>>
export type FunctionPlotPresetOptions = PresetScopeOptions<'FunctionPlot'> & {
  labels?: FunctionPlotLabels
  components?: FunctionPlotParts
}
const emptyCurves: Curve[] = []
const emptyParams: Parameter[] = []
const paramRowStyle = {
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '12px'
} as const

function renderPlotHeading(title: string | undefined, streaming: boolean) {
  if (title) return mathText(title)
  if (!streaming) return '函数图像'
  return h('span', { className: 'imd-skel imd-skel-text', style: { width: '9em' } })
}

function renderParameter(
  param: Parameter,
  value: number,
  onChange: (value: unknown) => void,
  controls: { Slider: ComponentType<LocalComponentProps>; NumberField?: ComponentType<LocalComponentProps> },
  labels?: FunctionPlotLabels
) {
  const { Slider, NumberField } = controls
  const range = { min: param.min, max: param.max, step: param.step, value, onChange }
  if (!NumberField) {
    return h(Slider, { key: param.name, label: labels?.parameter?.(param.name) ?? param.name, ...range })
  }
  return h('div', { key: param.name, className: 'if-param', style: paramRowStyle }, [
    h('span', { key: 'l', className: 'if-param-label' }, param.name),
    h(Slider, { key: 's', className: 'if-param-slider', label: labels?.parameter?.(param.name) ?? 'Parameter ' + param.name, ...range }),
    h(NumberField, { key: 'n', className: 'if-param-number', label: labels?.parameterInput?.(param.name) ?? 'Input ' + param.name, ...range })
  ])
}

export function functionPlotView(parts: FunctionPlotParts = {}, labels?: FunctionPlotLabels) {
  checkOverrides(parts)
  function FunctionPlot(raw: FunctionPlotProps) {
    const curvesProp = raw.curves ?? emptyCurves
    const paramsProp = raw.parameters ?? emptyParams
    const xMin = raw.xMin ?? -5
    const xMax = raw.xMax ?? 5
    const { title, yMin, yMax, cursor: initialCursor } = raw

    const controls = useComponents(parts)
    const streaming = useStreaming()
    const state = usePlotState({ parameters: paramsProp, xMin, xMax, cursor: initialCursor, streaming })
    const { Plot: PlotView, Slider, Button, Text } = required(controls, controlNames)
    const NumberField = controls.NumberField

    const error = streaming ? undefined : validatePlotInput({ parameters: paramsProp, xMin, xMax, yMin, yMax })
    if (error) return h(Text, { role: 'status' }, error)

    const params = streaming ? readyParameters(paramsProp) : paramsProp
    const boundsValid = xMin < xMax && (yMin === undefined || yMax === undefined || yMin < yMax)
    const curves = streaming ? readyCurves(curvesProp, state.values) : curvesProp
    const canDraw = boundsValid && curves.length > 0

    return h('figure', { className: 'imd-function', style: { containerType: 'inline-size' } }, [
      h('figcaption', { key: 'cap', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
        h(Text, { key: 't' }, renderPlotHeading(title, streaming)),
        h(Button, {
          key: 'r',
          onPress: state.reset,
          disabled: streaming,
          style: streaming ? { visibility: 'hidden' } : undefined
        }, '复位')
      ]),
      canDraw
        ? h(PlotView, {
          key: 'plot',
          curves,
          xMin,
          xMax,
          yMin,
          yMax,
          cursor: state.cursor,
          values: state.values,
          onCursorChange: state.cursorChange
        })
        : h(PlotSkeleton, { key: 'skel' }),
      ...params.map(param => renderParameter(
        param,
        state.values[param.name] ?? param.value,
        value => state.updateParam(param, value),
        { Slider, NumberField },
        labels
      ))
    ])
  }
  return { ...functionPlotContract, component: FunctionPlot }
}

export const presetFunctionPlot = definePreset((options: FunctionPlotPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => scopePreset({
  name: '@intelligent-md/function-plot/react',
  components: {
    FunctionPlot: {
      ...functionPlotView({ Plot, ...options.components }, options.labels),
      preview: functionPlotPreview
    }
  }
}, options))
