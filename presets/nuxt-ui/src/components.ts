import { bindPresetContracts, enabled, type OptionalFeatures } from '@intelligent-md/preset-contract'
import type { NuxtUISkeletonSet } from './skeletons.ts'
import {
  NuxtButtonView,
  NuxtCheckboxView,
  NuxtSwitchView,
  NuxtTextFieldView,
  NuxtToggleView,
  createNuxtNumberFieldView,
  createNuxtSelectView,
  createNuxtSliderView,
  type NuxtUIControlLabels
} from './fields.ts'
import {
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

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const nuxtColor = {
  type: 'enum',
  values: ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'neutral']
} as const
const nuxtSize = { type: 'enum', values: ['xs', 'sm', 'md', 'lg', 'xl'] } as const

export type NuxtUIOptionalFeature = 'timeline' | 'rate' | 'nativeProps'

const nativeProps = {
  Card: {
    variant: { type: 'enum', values: ['outline', 'solid', 'soft', 'subtle'] },
    description: text
  },
  Divider: {
    type: { type: 'enum', values: ['solid', 'dashed', 'dotted'] },
    label: text
  },
  Alert: {
    tone: { type: 'enum', values: ['neutral', 'info', 'success', 'danger', 'warning'] },
    variant: { type: 'enum', values: ['soft', 'solid', 'outline', 'subtle'] },
    close: flag
  },
  Badge: {
    tone: { type: 'enum', values: ['neutral', 'primary', 'info', 'success', 'warning', 'danger'] },
    variant: { type: 'enum', values: ['soft', 'outline', 'solid', 'subtle'] },
    size: nuxtSize
  },
  ProgressBar: {
    color: nuxtColor,
    size: { type: 'enum', values: ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'] }
  },
  Slider: {
    tooltip: flag,
    color: nuxtColor
  },
  Button: {
    block: flag,
    color: nuxtColor,
    size: nuxtSize
  }
} as const

function optionalAdapters(
  optional: OptionalFeatures<NuxtUIOptionalFeature> | undefined,
  sk: NuxtUISkeletonSet | undefined
) {
  return {
    ...(enabled(optional, 'timeline') ? {
      Timeline: { component: NuxtTimelineView, skeleton: false },
      TimelineItem: { component: NuxtTimelineItemView, skeleton: false }
    } : {}),
    ...(enabled(optional, 'rate') ? {
      Rate: { component: NuxtRateView, skeleton: sk?.NuxtRateSkeleton }
    } : {})
  }
}

export function buildComponents(
  labels: NuxtUIControlLabels,
  optional: OptionalFeatures<NuxtUIOptionalFeature> | undefined,
  sk: NuxtUISkeletonSet | undefined
) {
  return bindPresetContracts({
    Card: { component: NuxtCardView, skeleton: false },
    Divider: { component: NuxtDividerView, skeleton: false },
    Alert: { component: NuxtAlertView, skeleton: sk?.NuxtAlertSkeleton },
    Badge: { component: NuxtBadgeView, skeleton: false },
    ProgressBar: { component: createNuxtProgressBarView(labels.progress), skeleton: sk?.NuxtProgressSkeleton },
    Meter: { component: createNuxtMeterView(labels.meter), skeleton: sk?.NuxtProgressSkeleton },
    Slider: { component: createNuxtSliderView(labels.value), skeleton: sk?.NuxtSliderSkeleton },
    NumberField: { component: createNuxtNumberFieldView(labels.value), skeleton: sk?.NuxtInputSkeleton },
    Select: { component: createNuxtSelectView(labels.select), skeleton: sk?.NuxtInputSkeleton },
    Checkbox: { component: NuxtCheckboxView, skeleton: sk?.NuxtCheckboxSkeleton },
    Switch: { component: NuxtSwitchView, skeleton: sk?.NuxtSwitchSkeleton },
    Toggle: { component: NuxtToggleView, skeleton: sk?.NuxtButtonSkeleton },
    TextField: { component: NuxtTextFieldView, skeleton: sk?.NuxtInputSkeleton },
    Button: { component: NuxtButtonView, skeleton: sk?.NuxtButtonSkeleton },
    ...optionalAdapters(optional, sk)
  }, enabled(optional, 'nativeProps') ? nativeProps : {})
}
