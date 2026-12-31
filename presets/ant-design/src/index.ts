import { createElement as h } from 'react'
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
import { buildComponents, type AntDesignImageOptions, type AntDesignOptionalFeature } from './components.ts'
import {
  createAntDesignSkeletons,
  defaultAntDesignSkeletonLabels,
  type AntDesignSkeletonLabels
} from './skeletons.ts'
import { AntMarkdownTable, AntStyledTable } from './table.ts'
import {
  AntButtonView,
  AntTaskCheckbox,
  createAntKitSlider,
  createAntNumberFieldView,
  type AntButtonProps,
  type AntDesignControlLabels,
  type AntNumberFieldProps
} from './fields.ts'

export type AntDesignLabels = AntDesignControlLabels & {
  loadingImage: string
  loadingAlert: string
  loadingStatistic: string
  loadingProgress: string
  loadingSlider: string
  loadingRate: string
  loadingInput: string
  loadingSwitch: string
  loadingCheckbox: string
  loadingButton: string
}

export const defaultAntDesignLabels: AntDesignLabels = {
  value: 'Value',
  progress: 'Progress',
  meter: 'Meter',
  select: 'Select',
  loadingImage: defaultAntDesignSkeletonLabels.image,
  loadingAlert: defaultAntDesignSkeletonLabels.alert,
  loadingStatistic: defaultAntDesignSkeletonLabels.statistic,
  loadingProgress: defaultAntDesignSkeletonLabels.progress,
  loadingSlider: defaultAntDesignSkeletonLabels.slider,
  loadingRate: defaultAntDesignSkeletonLabels.rate,
  loadingInput: defaultAntDesignSkeletonLabels.input,
  loadingSwitch: defaultAntDesignSkeletonLabels.switch,
  loadingCheckbox: defaultAntDesignSkeletonLabels.checkbox,
  loadingButton: defaultAntDesignSkeletonLabels.button
}

function toSkeletonLabels(labels: AntDesignLabels): AntDesignSkeletonLabels {
  return {
    image: labels.loadingImage,
    alert: labels.loadingAlert,
    statistic: labels.loadingStatistic,
    progress: labels.loadingProgress,
    slider: labels.loadingSlider,
    rate: labels.loadingRate,
    input: labels.loadingInput,
    switch: labels.loadingSwitch,
    checkbox: labels.loadingCheckbox,
    button: labels.loadingButton
  }
}

export type AntDesignComponentName = keyof ReturnType<typeof buildComponents>

export type AntDesignPresetOptions = PresetScopeOptions<AntDesignComponentName> & {
  optional?: OptionalFeatures<AntDesignOptionalFeature>
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  skeletons?: boolean
  table?: 'antd-table' | 'styled' | false
  images?: AntDesignImageOptions
  labels?: Partial<AntDesignLabels>
}

export function createAntDesignMarkdownRoutes(
  tableMode: 'antd-table' | 'styled' | false = 'antd-table'
): MarkdownRoutes {
  return {
    hr: 'Divider',
    img: 'Image',
    checkbox: AntTaskCheckbox,
    ...(tableMode === 'antd-table' ? { table: AntMarkdownTable } : {}),
    ...(tableMode === 'styled' ? { table: AntStyledTable } : {})
  }
}

function buildKitUI(labels: AntDesignLabels) {
  const AntKitSlider = createAntKitSlider(labels.value)
  const AntNumberField = createAntNumberFieldView(labels.value)
  function AntCompactNumberField(props: AntNumberFieldProps) {
    return h(AntNumberField, { ...props, size: props.size ?? 'small' })
  }
  function AntCompactButton(props: AntButtonProps) {
    return h(AntButtonView, { ...props, variant: props.variant ?? 'secondary', size: props.size ?? 'small' })
  }
  return {
    Text: 'span',
    Slider: { component: AntKitSlider },
    NumberField: { component: AntCompactNumberField },
    Button: { component: AntCompactButton }
  }
}

export const presetAntDesign = definePreset((options: AntDesignPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels: AntDesignLabels = { ...defaultAntDesignLabels, ...options.labels }
  const sk = (options.skeletons ?? false) ? createAntDesignSkeletons(toSkeletonLabels(labels)) : undefined
  const components = buildComponents(labels, options.optional, options.images, sk)
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createAntDesignMarkdownRoutes(options.table ?? 'antd-table'),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-ant-design',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: buildKitUI(labels),
    layouts: options.layouts ?? false
  }, options)
})

export type { AntDesignImageOptions, AntDesignOptionalFeature } from './components.ts'
export {
  AntAlertSkeleton,
  AntButtonSkeleton,
  AntCheckboxSkeleton,
  AntImageSkeleton,
  AntInputSkeleton,
  AntProgressSkeleton,
  AntRateSkeleton,
  AntSliderSkeleton,
  AntStatisticSkeleton,
  AntSwitchSkeleton,
  createAntDesignSkeletons,
  defaultAntDesignSkeletonLabels,
  defaultAntDesignSkeletons,
  type AntDesignSkeletonLabels,
  type AntDesignSkeletonSet
} from './skeletons.ts'
export { AntMarkdownTable, AntStyledTable } from './table.ts'
export {
  AntButtonView,
  AntCheckboxView,
  AntSwitchView,
  AntTaskCheckbox,
  AntTextFieldView,
  AntToggleView,
  createAntKitSlider,
  createAntNumberFieldView,
  createAntSelectView,
  createAntSliderView,
  type AntDesignControlLabels
} from './fields.ts'
export {
  AntAlertView,
  AntBadgeView,
  AntCardView,
  AntDividerView,
  AntRateView,
  AntStatisticView,
  AntTimelineItemView,
  AntTimelineView,
  createAntImageView,
  createAntMeterView,
  createAntProgressBarView
} from './wrappers.ts'
