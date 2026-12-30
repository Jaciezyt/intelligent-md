import {
  ElCard,
  ElCheckbox,
  ElCheckboxButton,
  ElCol,
  ElDivider,
  ElImage,
  ElRate,
  ElRow,
  ElSlider,
  ElStatistic,
  ElTag,
  ElTimeline,
  ElTimelineItem
} from 'element-plus'
import { bindPresetContracts, enabled, type OptionalFeatures } from '@intelligent-md/preset-contract'
import type { Shape } from '@intelligent-md/core'
import type { ElementSkeletonSet } from './skeletons.ts'
import {
  ElementAlertView,
  ElementButtonView,
  ElementMeterView,
  ElementNumberFieldView,
  ElementProgressBarView,
  ElementSelectView,
  ElementSwitchView,
  ElementTextFieldView
} from './wrappers.ts'

export type ElementImageOptions = {
  keys: readonly string[]
  resolve: (key: string) => string
}

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const tone = { type: 'enum', values: ['primary', 'success', 'warning', 'danger', 'info'] } as const

export type ElementOptionalFeature = 'grid' | 'image' | 'statistic' | 'timeline' | 'rate' | 'nativeProps'

const nativeProps = {
  Card: { footer: text, shadow: { type: 'enum', values: ['never', 'hover', 'always'], default: 'never' } },
  Badge: { round: flag, tone: { type: 'enum', values: ['neutral', ...tone.values] } },
  Alert: {
    description: text,
    tone: { type: 'enum', values: ['neutral', 'info', 'success', 'danger', 'warning'] },
    showIcon: { type: 'boolean', default: true },
    closable: flag
  },
  ProgressBar: {
    variant: { type: 'enum', values: ['line', 'circle', 'dashboard'] },
    status: { type: 'enum', values: ['success', 'warning', 'exception'] },
    strokeWidth: { type: 'integer', min: 1, max: 24 }
  },
  Slider: { showInput: flag },
  Switch: { activeText: text, inactiveText: text },
  Button: { tone, plain: flag }
} as const

function imageOptions(images: ElementImageOptions | undefined, preview: boolean) {
  const props: Record<string, Shape> = {}
  if (images) props.src = { type: 'enum', values: images.keys, required: true }
  if (preview) {
    const limit = images?.keys.length ?? 32
    props.previewSrcList = {
      type: 'array',
      items: images ? { type: 'enum', values: images.keys } : text,
      maxLength: limit
    }
    props.initialIndex = { type: 'integer', min: 0, max: Math.max(0, limit - 1) }
    props.previewTeleported = { type: 'boolean', default: true }
  }
  const encode = images && {
    src: (key: string) => images.resolve(key),
    ...(preview ? { previewSrcList: (keys: string[]) => keys.map(key => images.resolve(key)) } : {})
  }
  return { props, encode }
}

const events = { change: 'update:modelValue' }
const input = { props: { value: 'modelValue', label: 'ariaLabel' }, events }

function optionalAdapters(optional: OptionalFeatures<ElementOptionalFeature> | undefined, sk: ElementSkeletonSet | undefined) {
  return {
    ...(enabled(optional, 'grid') ? {
      Row: { component: ElRow, skeleton: false },
      Col: { component: ElCol, skeleton: false }
    } : {}),
    ...(enabled(optional, 'statistic') ? {
      Statistic: {
        component: ElStatistic,
        skeleton: sk?.StatisticSkeleton,
        props: { tone: 'valueStyle' },
        encode: { tone: (type: string) => ({ color: 'var(--el-color-' + type + ')' }) }
      }
    } : {}),
    ...(enabled(optional, 'timeline') ? {
      Timeline: { component: ElTimeline, skeleton: false },
      TimelineItem: { component: ElTimelineItem, skeleton: false, props: { tone: 'type' } }
    } : {}),
    ...(enabled(optional, 'rate') ? {
      Rate: { component: ElRate, skeleton: sk?.RateSkeleton, ...input }
    } : {})
  }
}

export function buildComponents(
  optional: OptionalFeatures<ElementOptionalFeature> | undefined,
  images: ElementImageOptions | undefined,
  sk: ElementSkeletonSet | undefined
) {
  const image = imageOptions(images, enabled(optional, 'image'))
  return bindPresetContracts({
    Card: { component: ElCard, skeleton: false, props: { title: 'header' } },
    Image: { component: ElImage, skeleton: sk?.ImageSkeleton, encode: image.encode },
    Divider: { component: ElDivider, skeleton: false },
    Alert: { component: ElementAlertView, skeleton: sk?.AlertSkeleton },
    Badge: {
      component: ElTag,
      skeleton: false,
      props: { tone: 'type', variant: 'effect' },
      encode: {
        tone: (tone: string) => tone === 'neutral' ? 'info' : tone,
        variant: (variant: string) => variant === 'outline' ? 'plain' : 'light'
      }
    },
    ProgressBar: { component: ElementProgressBarView, skeleton: sk?.ProgressSkeleton },
    Meter: { component: ElementMeterView, skeleton: sk?.ProgressSkeleton },
    Slider: { component: ElSlider, skeleton: sk?.SliderSkeleton, ...input },
    NumberField: { component: ElementNumberFieldView, skeleton: sk?.InputSkeleton, ...input },
    Select: { component: ElementSelectView, skeleton: sk?.InputSkeleton, props: { value: 'modelValue' }, events },
    Checkbox: {
      component: ElCheckbox,
      skeleton: sk?.CheckboxSkeleton,
      props: { checked: 'modelValue', label: 'ariaLabel' },
      events
    },
    Switch: { component: ElementSwitchView, skeleton: sk?.SwitchSkeleton, props: { checked: 'modelValue' }, events },
    Toggle: { component: ElCheckboxButton, skeleton: sk?.ButtonSkeleton, props: { pressed: 'modelValue' }, events },
    TextField: { component: ElementTextFieldView, skeleton: sk?.InputSkeleton, props: { value: 'modelValue' }, events },
    Button: { component: ElementButtonView, skeleton: sk?.ButtonSkeleton },
    ...optionalAdapters(optional, sk)
  }, {
    Image: image.props,
    ...(enabled(optional, 'nativeProps') ? nativeProps : {})
  })
}
