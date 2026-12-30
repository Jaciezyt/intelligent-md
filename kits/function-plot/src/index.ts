import { definePreset, scopePreset, type ExplicitRegistration, type Preset, type PresetScopeOptions } from '@intelligent-md/runtime'
import { functionPlotPreview, type FunctionPlotLabels } from './contract.ts'
import { Plot } from './canvas.ts'
import { functionPlotView, type FunctionPlotParts } from './view.ts'

export type FunctionPlotPresetOptions = PresetScopeOptions<'FunctionPlot'> & {
  labels?: FunctionPlotLabels
  components?: FunctionPlotParts
}

export const presetFunctionPlot = definePreset((options: FunctionPlotPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => scopePreset({
  name: '@intelligent-md/function-plot',
  components: {
    FunctionPlot: {
      ...functionPlotView({ Plot, ...options.components }, options.labels),
      preview: functionPlotPreview
    }
  }
}, options))

export { functionPlotContract, functionPlotPreview, parameterNames, expressionSyntax, type FunctionPlotLabels } from './contract.ts'
export { compileExpression } from './expression.ts'
export { samplePlot, ticks, formatNumber, type Bounds } from './plot.ts'
export { functionPlotView, type Curve, type FunctionPlotParts, type Parameter, type PlotProps } from './view.ts'
export { Plot } from './canvas.ts'
