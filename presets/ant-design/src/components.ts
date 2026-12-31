import { bindPresetContracts, enabled, type OptionalFeatures } from '@intelligent-md/preset-contract'
import type { Shape } from '@intelligent-md/core'
import type { AntDesignSkeletonSet } from './skeletons.ts'
import {
  AntButtonView,
  AntCheckboxView,
  AntSwitchView,
  AntTextFieldView,
  AntToggleView,
  createAntNumberFieldView,
  createAntSelectView,
  createAntSliderView,
  type AntDesignControlLabels
} from './fields.ts'
import {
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

export type AntDesignImageOptions = {
  keys: readonly string[]
  resolve: (key: string) => string
}

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const

export type AntDesignOptionalFeature = 'image' | 'statistic' | 'timeline' | 'rate' | 'nativeProps'

const nativeProps = {
  Card: {
    variant: { type: 'enum', values: ['outlined', 'borderless'] },
    size: { type: 'enum', values: ['medium', 'small'] },
    hoverable: flag
  },
  Divider: {
    dashed: flag,
    variant: { type: 'enum', values: ['solid', 'dashed', 'dotted'] }
  },
  Alert: {
    tone: { type: 'enum', values: ['neutral', 'info', 'success', 'danger', 'warning'] },
    showIcon: { type: 'boolean', default: true },
    closable: flag,
    banner: flag
  },
  Badge: {
    tone: { type: 'enum', values: ['neutral', 'primary', 'info', 'success', 'warning', 'danger'] },
    variant: { type: 'enum', values: ['soft', 'outline', 'solid'] }
  },
  ProgressBar: {
    variant: { type: 'enum', values: ['line', 'circle', 'dashboard'] },
    status: { type: 'enum', values: ['normal', 'active', 'success', 'exception'] },
    strokeWidth: { type: 'integer', min: 1, max: 24 }
  },
  Switch: { checkedText: text, uncheckedText: text },
  Button: {
    danger: flag,
    shape: { type: 'enum', values: ['default', 'circle', 'round'] },
    block: flag
  }
} as const

function imageOptions(images: AntDesignImageOptions | undefined, preview: boolean) {
  const props: Record<string, Shape> = {}
  if (images) props.src = { type: 'enum', values: images.keys, required: true }
  if (preview) {
    const limit = images?.keys.length ?? 32
    props.preview = { type: 'boolean', default: true }
    props.previewSrcList = {
      type: 'array',
      items: images ? { type: 'enum', values: images.keys } : text,
      maxLength: limit
    }
    props.initialIndex = { type: 'integer', min: 0, max: Math.max(0, limit - 1) }
  }
  const encode = images && {
    src: (key: string) => images.resolve(key),
    ...(preview ? { previewSrcList: (keys: string[]) => keys.map(key => images.resolve(key)) } : {})
  }
  return { props, encode }
}

function optionalAdapters(
  optional: OptionalFeatures<AntDesignOptionalFeature> | undefined,
  sk: AntDesignSkeletonSet | undefined
) {
  return {
    ...(enabled(optional, 'statistic') ? {
      Statistic: { component: AntStatisticView, skeleton: sk?.AntStatisticSkeleton }
    } : {}),
    ...(enabled(optional, 'timeline') ? {
      Timeline: { component: AntTimelineView, skeleton: false },
      TimelineItem: { component: AntTimelineItemView, skeleton: false }
    } : {}),
    ...(enabled(optional, 'rate') ? {
      Rate: { component: AntRateView, skeleton: sk?.AntRateSkeleton }
    } : {})
  }
}

export function buildComponents(
  labels: AntDesignControlLabels,
  optional: OptionalFeatures<AntDesignOptionalFeature> | undefined,
  images: AntDesignImageOptions | undefined,
  sk: AntDesignSkeletonSet | undefined
) {
  const allowPreview = enabled(optional, 'image')
  const image = imageOptions(images, allowPreview)
  return bindPresetContracts({
    Card: { component: AntCardView, skeleton: false },
    Image: { component: createAntImageView(allowPreview), skeleton: sk?.AntImageSkeleton, encode: image.encode },
    Divider: { component: AntDividerView, skeleton: false },
    Alert: { component: AntAlertView, skeleton: sk?.AntAlertSkeleton },
    Badge: { component: AntBadgeView, skeleton: false },
    ProgressBar: { component: createAntProgressBarView(labels.progress), skeleton: sk?.AntProgressSkeleton },
    Meter: { component: createAntMeterView(labels.meter), skeleton: sk?.AntProgressSkeleton },
    Slider: { component: createAntSliderView(labels.value), skeleton: sk?.AntSliderSkeleton },
    NumberField: { component: createAntNumberFieldView(labels.value), skeleton: sk?.AntInputSkeleton },
    Select: { component: createAntSelectView(labels.select), skeleton: sk?.AntInputSkeleton },
    Checkbox: { component: AntCheckboxView, skeleton: sk?.AntCheckboxSkeleton },
    Switch: { component: AntSwitchView, skeleton: sk?.AntSwitchSkeleton },
    Toggle: { component: AntToggleView, skeleton: sk?.AntButtonSkeleton },
    TextField: { component: AntTextFieldView, skeleton: sk?.AntInputSkeleton },
    Button: { component: AntButtonView, skeleton: sk?.AntButtonSkeleton },
    ...optionalAdapters(optional, sk)
  }, {
    Image: image.props,
    ...(enabled(optional, 'nativeProps') ? nativeProps : {})
  })
}
