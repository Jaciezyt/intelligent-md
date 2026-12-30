import { createElement as h, type ComponentProps } from 'react'
import { Button, NumberField, Slider } from '@astrafoundry/design/ui'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'
import { functionPlotPreview } from '@intelligent-md/function-plot/contract'
import { definePreset, scopePreset, type ExplicitRegistration, type Preset, type PresetScopeOptions } from '@intelligent-md/runtime'
import { defaultAstraLabels, type AstraLabels } from './components.ts'

export type AstraFunctionPlotOptions = PresetScopeOptions<'FunctionPlot'> & {
  labels?: Partial<Pick<AstraLabels, 'increment' | 'decrement' | 'parameter' | 'parameterInput'>>
}

type PlotParameterProps = {
  label: string
  min: number
  max: number
  step?: number
  value: number
  onChange: (value: number) => void
}

export function createAstraPlotParameter(labels: Pick<AstraLabels, 'increment' | 'decrement' | 'parameter' | 'parameterInput'>) {
  return function AstraPlotParameter({ label, onChange, ...range }: PlotParameterProps) {
    function update(value: number | readonly number[] | null) {
      if (typeof value === 'number') onChange(value)
    }
    return h('div', { className: 'imd-astra-plot-param', 'data-material': 'raised' },
      h('span', { className: 'imd-astra-plot-param-label' }, label),
      h(Slider, {
        ...range,
        className: 'imd-astra-plot-slider',
        'aria-label': labels.parameter(label),
        onValueChange: update
      }),
      h(NumberField, {
        ...range,
        size: 'sm',
        className: 'imd-astra-plot-number',
        'aria-label': labels.parameterInput(label),
        decrementLabel: labels.decrement,
        incrementLabel: labels.increment,
        onValueChange: update
      }))
  }
}

export function AstraPlotButton(props: ComponentProps<typeof Button>) {
  return h(Button, { ...props, variant: 'secondary', size: 'sm' })
}

export const presetAstraFunctionPlot = definePreset((options: AstraFunctionPlotOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels = { ...defaultAstraLabels, ...options.labels }
  const PlotParameter = createAstraPlotParameter(labels)
  return scopePreset({
    name: '@intelligent-md/preset-astra/function-plot',
    components: {
      FunctionPlot: {
        ...functionPlotView({
          Plot,
          Slider: PlotParameter,
          Button: { component: AstraPlotButton, events: { press: 'click' } },
          Text: 'strong'
        }),
        preview: functionPlotPreview
      }
    }
  }, options)
})
