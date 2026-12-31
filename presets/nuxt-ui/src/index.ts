import { defineComponent, h } from 'vue'
import type { DialectsConfig } from '@intelligent-md/core'
import {
  definePreset,
  scopePreset,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'
import type { OptionalFeatures } from '@intelligent-md/preset-contract'
import { buildComponents, type NuxtUIOptionalFeature } from './components.ts'
import {
  NuxtButtonView,
  NuxtTaskCheckbox,
  createNuxtKitSlider,
  createNuxtNumberFieldView,
  type NuxtUIControlLabels
} from './fields.ts'
import {
  createNuxtUISkeletons,
  defaultNuxtUISkeletonLabels,
  type NuxtUISkeletonLabels
} from './skeletons.ts'
import { NuxtMarkdownTable, NuxtStyledTable } from './table.ts'

export type NuxtUILabels = NuxtUIControlLabels & {
  loadingAlert: string
  loadingProgress: string
  loadingSlider: string
  loadingRate: string
  loadingInput: string
  loadingSwitch: string
  loadingCheckbox: string
  loadingButton: string
}

export const defaultNuxtUILabels: NuxtUILabels = {
  value: 'Value',
  progress: 'Progress',
  meter: 'Meter',
  select: 'Select',
  loadingAlert: defaultNuxtUISkeletonLabels.alert,
  loadingProgress: defaultNuxtUISkeletonLabels.progress,
  loadingSlider: defaultNuxtUISkeletonLabels.slider,
  loadingRate: defaultNuxtUISkeletonLabels.rate,
  loadingInput: defaultNuxtUISkeletonLabels.input,
  loadingSwitch: defaultNuxtUISkeletonLabels.switch,
  loadingCheckbox: defaultNuxtUISkeletonLabels.checkbox,
  loadingButton: defaultNuxtUISkeletonLabels.button
}

function toSkeletonLabels(labels: NuxtUILabels): NuxtUISkeletonLabels {
  return {
    alert: labels.loadingAlert,
    progress: labels.loadingProgress,
    slider: labels.loadingSlider,
    rate: labels.loadingRate,
    input: labels.loadingInput,
    switch: labels.loadingSwitch,
    checkbox: labels.loadingCheckbox,
    button: labels.loadingButton
  }
}

export type NuxtUIComponentName = keyof ReturnType<typeof buildComponents>

export type NuxtUIPresetOptions = PresetScopeOptions<NuxtUIComponentName> & {
  optional?: OptionalFeatures<NuxtUIOptionalFeature>
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  skeletons?: boolean
  table?: 'card' | 'styled' | false
  labels?: Partial<NuxtUILabels>
}

export function createNuxtUIMarkdownRoutes(
  tableMode: 'card' | 'styled' | false = 'card'
): MarkdownRoutes {
  return {
    hr: 'Divider',
    checkbox: NuxtTaskCheckbox,
    ...(tableMode === 'card' ? { table: NuxtMarkdownTable } : {}),
    ...(tableMode === 'styled' ? { table: NuxtStyledTable } : {})
  }
}

function buildKitUI(labels: NuxtUILabels) {
  const NuxtKitSlider = createNuxtKitSlider(labels.value)
  const NuxtNumberField = createNuxtNumberFieldView(labels.value)
  const NuxtCompactNumberField = defineComponent({
    name: 'NuxtCompactNumberField',
    inheritAttrs: false,
    setup: (_, { attrs }) => () => h(NuxtNumberField, { ...attrs, size: 'sm' })
  })
  const NuxtCompactButton = defineComponent({
    name: 'NuxtCompactButton',
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => () => h(NuxtButtonView, { ...attrs, size: 'sm' }, slots)
  })
  return {
    Text: 'span',
    Slider: { component: NuxtKitSlider },
    NumberField: { component: NuxtCompactNumberField },
    Button: { component: NuxtCompactButton }
  }
}

export const presetNuxtUI = definePreset((options: NuxtUIPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels: NuxtUILabels = { ...defaultNuxtUILabels, ...options.labels }
  const sk = (options.skeletons ?? false) ? createNuxtUISkeletons(toSkeletonLabels(labels)) : undefined
  const components = buildComponents(labels, options.optional, sk)
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createNuxtUIMarkdownRoutes(options.table ?? 'card'),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-nuxt-ui',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: buildKitUI(labels),
    layouts: options.layouts ?? false
  }, options)
})

export type { NuxtUIOptionalFeature } from './components.ts'
export {
  NuxtButtonView,
  NuxtCheckboxView,
  NuxtSwitchView,
  NuxtTaskCheckbox,
  NuxtTextFieldView,
  NuxtToggleView,
  createNuxtKitSlider,
  createNuxtNumberFieldView,
  createNuxtSelectView,
  createNuxtSliderView,
  type NuxtUIControlLabels
} from './fields.ts'
export {
  NuxtAlertSkeleton,
  NuxtButtonSkeleton,
  NuxtCheckboxSkeleton,
  NuxtInputSkeleton,
  NuxtProgressSkeleton,
  NuxtRateSkeleton,
  NuxtSliderSkeleton,
  NuxtSwitchSkeleton,
  createNuxtUISkeletons,
  defaultNuxtUISkeletonLabels,
  defaultNuxtUISkeletons,
  type NuxtUISkeletonLabels,
  type NuxtUISkeletonSet
} from './skeletons.ts'
export { NuxtMarkdownTable, NuxtStyledTable } from './table.ts'
export {
  NuxtAlertView,
  NuxtBadgeView,
  NuxtCardView,
  NuxtDividerView,
  NuxtRateView,
  NuxtTimelineItemView,
  NuxtTimelineView,
  createNuxtMeterView,
  createNuxtProgressBarView
} from './wrappers.ts'
