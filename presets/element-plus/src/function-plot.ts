import { defineComponent, h } from 'vue'
import { ElButton, ElInputNumber, ElSlider } from 'element-plus'
import { functionPlotView, Plot } from '@intelligent-md/function-plot'
import { functionPlotPreview } from '@intelligent-md/function-plot/contract'
import { definePreset, scopePreset, type ExplicitRegistration, type Preset, type PresetScopeOptions } from '@intelligent-md/runtime'

export type ElementFunctionPlotOptions = PresetScopeOptions<'FunctionPlot'> & {
  labels?: {
    parameter?: (name: string) => string
    parameterInput?: (name: string) => string
  }
}

function createElementPlotParameter(labels: ElementFunctionPlotOptions['labels']) {
  return defineComponent({
    name: 'ElementPlotParameter',
    props: { label: { type: String, required: true }, min: Number, max: Number, step: Number, value: Number },
    emits: ['change'],
    setup(props, { emit }) {
      function update(value: unknown) {
        if (typeof value === 'number') emit('change', value)
      }
      return () => {
        const { label, value, min, max, step } = props
        const range = { min, max, step, modelValue: value, 'onUpdate:modelValue': update }
        return h('div', { class: 'imd-el-plot-param' }, [
          h('span', label),
          h(ElSlider, { ...range, ariaLabel: labels?.parameter?.(label) ?? 'Parameter ' + label }),
          h(ElInputNumber, { ...range, size: 'small', ariaLabel: labels?.parameterInput?.(label) ?? 'Input ' + label })
        ])
      }
    }
  })
}

export const presetElementPlusFunctionPlot = definePreset((options: ElementFunctionPlotOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  return scopePreset({
    name: '@intelligent-md/preset-element-plus/function-plot',
    components: {
      FunctionPlot: {
        ...functionPlotView({
          Plot,
          Slider: createElementPlotParameter(options.labels),
          Button: { component: ElButton, events: { press: 'click' } },
          Text: 'strong'
        }),
        preview: functionPlotPreview
      }
    }
  }, options)
})
