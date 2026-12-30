import { defineComponent, h } from 'vue'
import { ElSlider } from 'element-plus'
import {
  definePreset,
  scopePreset,
  type DialectsConfig,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'
import type { OptionalFeatures } from '@intelligent-md/preset-contract'
import { buildComponents, type ElementImageOptions, type ElementOptionalFeature } from './components.ts'
import { createElementSkeletons, type ElementSkeletonLabels } from './skeletons.ts'
import { ElementMarkdownTable, ElementStyledTable } from './table.ts'
import { ElementButtonView, ElementNumberFieldView, ElementTaskCheckbox } from './wrappers.ts'

export type ElementComponentName = keyof ReturnType<typeof buildComponents>

export type ElementPresetOptions = PresetScopeOptions<ElementComponentName> & {
  optional?: OptionalFeatures<ElementOptionalFeature>
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  skeletons?: boolean
  table?: 'el-table' | 'styled' | false
  images?: ElementImageOptions
  labels?: Partial<ElementSkeletonLabels>
}

export function createElementMarkdownRoutes(
  tableMode: 'el-table' | 'styled' | false = 'el-table'
): MarkdownRoutes {
  return {
    hr: 'Divider',
    img: 'Image',
    checkbox: ElementTaskCheckbox,
    ...(tableMode === 'el-table' ? { table: ElementMarkdownTable } : {}),
    ...(tableMode === 'styled' ? { table: ElementStyledTable } : {})
  }
}

const ElementCompactNumberField = defineComponent({
  name: 'ElementCompactNumberField',
  setup: () => () => h(ElementNumberFieldView, { size: 'small' })
})

const kitUI = {
  Text: 'span',
  Slider: { component: ElSlider, props: { value: 'modelValue', label: 'ariaLabel' }, events: { change: 'update:modelValue' } },
  NumberField: { component: ElementCompactNumberField, props: { value: 'modelValue', label: 'ariaLabel' }, events: { change: 'update:modelValue' } },
  Button: { component: ElementButtonView }
}

export const presetElementPlus = definePreset((options: ElementPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const sk = (options.skeletons ?? true) ? createElementSkeletons(options.labels) : undefined
  const components = buildComponents(options.optional, options.images, sk)
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createElementMarkdownRoutes(options.table ?? 'el-table'),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-element-plus',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: kitUI,
    layouts: options.layouts ?? false
  }, options)
})

export type { ElementImageOptions, ElementOptionalFeature } from './components.ts'
export {
  AlertSkeleton,
  ButtonSkeleton,
  CheckboxSkeleton,
  createElementSkeletons,
  defaultElementLabels,
  defaultElementSkeletons,
  ImageSkeleton,
  InputSkeleton,
  ProgressSkeleton,
  RateSkeleton,
  SliderSkeleton,
  StatisticSkeleton,
  SwitchSkeleton,
  type ElementSkeletonLabels,
  type ElementSkeletonSet
} from './skeletons.ts'
export { ElementMarkdownTable, ElementStyledTable } from './table.ts'
export {
  ElementAlertView,
  ElementButtonView,
  ElementMeterView,
  ElementNumberFieldView,
  ElementProgressBarView,
  ElementSelectView,
  ElementSwitchView,
  ElementTaskCheckbox,
  ElementTextFieldView
} from './wrappers.ts'
