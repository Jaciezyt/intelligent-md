import {
  ElCard,
  ElCheckbox,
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
import type { Shape } from '@intelligent-md/core'
import type { ExplicitRegistration } from '@intelligent-md/runtime'
import type { ElementSkeletonSet } from './skeletons.ts'
import {
  ElementAlertView,
  ElementButtonView,
  ElementProgressBarView,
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
const alertTone = { type: 'enum', values: ['info', 'success', 'warning', 'danger'] } as const
const percentage = { type: 'number', min: 0, max: 100, default: 0 } as const

function buildImageRegistration(images: ElementImageOptions | undefined, skeleton: unknown): ExplicitRegistration {
  const srcShape: Shape = images
    ? { type: 'enum', values: images.keys, required: true }
    : { type: 'string', required: true }
  const previewListShape: Shape = images
    ? { type: 'array', items: { type: 'enum', values: images.keys }, maxLength: images.keys.length }
    : { type: 'array', items: text, maxLength: 32 }
  return {
    component: ElImage,
    preview: { partial: true, require: ['src'] },
    ...(skeleton ? { skeleton } : {}),
    contract: {
      content: 'none',
      props: {
        src: srcShape,
        alt: text,
        fit: { type: 'enum', values: ['cover', 'contain'], default: 'contain' },
        previewSrcList: previewListShape,
        initialIndex: { type: 'integer', min: 0, max: images ? Math.max(0, images.keys.length - 1) : 31 },
        previewTeleported: { type: 'boolean', default: true }
      }
    },
    ...(images ? {
      encode: {
        src: (key: string) => images.resolve(key),
        previewSrcList: (keys: string[]) => keys.map(key => images.resolve(key))
      }
    } : {})
  }
}

export function buildDisplayComponents(
  images: ElementImageOptions | undefined,
  sk: ElementSkeletonSet | undefined
): Record<string, ExplicitRegistration> {
  return {
    Row: {
      component: ElRow,
      preview: true,
      skeleton: false,
      contract: { content: 'blocks', props: { gutter: { type: 'integer', min: 0, max: 32 } } }
    },
    Col: {
      component: ElCol,
      preview: true,
      skeleton: false,
      contract: { content: 'blocks', props: { span: { type: 'integer', min: 1, max: 24 } } }
    },
    Divider: { component: ElDivider, preview: true, skeleton: false, contract: { content: 'none', props: {} } },
    Image: buildImageRegistration(images, sk?.ImageSkeleton),
    Card: {
      component: ElCard,
      preview: { partial: true, require: ['title'] },
      skeleton: false,
      contract: {
        content: 'blocks',
        props: {
          title: text,
          footer: text,
          shadow: { type: 'enum', values: ['never', 'hover', 'always'], default: 'never' }
        }
      },
      props: { title: 'header' }
    },
    Alert: {
      component: ElementAlertView,
      preview: { partial: true, require: ['title'] },
      ...(sk ? { skeleton: sk.AlertSkeleton } : {}),
      contract: {
        content: 'inline',
        props: { title: { ...text, required: true }, description: text, tone: alertTone, showIcon: { type: 'boolean', default: true }, closable: flag }
      }
    },
    Tag: { component: ElTag, preview: true, skeleton: false, contract: { content: 'inline', props: { tone, round: flag } }, props: { tone: 'type' } },
    Statistic: {
      component: ElStatistic,
      preview: { partial: true, require: ['value'] },
      ...(sk ? { skeleton: sk.StatisticSkeleton } : {}),
      contract: {
        content: 'none',
        props: { title: text, value: { type: 'number', required: true }, prefix: text, suffix: text, precision: { type: 'integer', min: 0, max: 6 }, tone }
      },
      props: { tone: 'valueStyle' },
      encode: { tone: (type: string) => ({ color: 'var(--el-color-' + type + ')' }) }
    },
    Timeline: { component: ElTimeline, preview: true, skeleton: false, contract: { content: 'blocks', props: {} } },
    TimelineItem: {
      component: ElTimelineItem,
      preview: true,
      skeleton: false,
      contract: { content: 'blocks', props: { timestamp: text, tone, hollow: flag } },
      props: { tone: 'type' }
    }
  }
}

function buildRangeComponents(sk: ElementSkeletonSet | undefined): Record<string, ExplicitRegistration> {
  return {
    ProgressBar: {
      component: ElementProgressBarView,
      ...(sk ? { skeleton: sk.ProgressSkeleton } : {}),
      contract: {
        content: 'none',
        props: {
          value: percentage,
          label: text,
          variant: { type: 'enum', values: ['line', 'circle', 'dashboard'] },
          status: { type: 'enum', values: ['success', 'warning', 'exception'] },
          strokeWidth: { type: 'integer', min: 1, max: 24 }
        },
        model: { prop: 'value', event: 'change' },
        events: { change: percentage }
      }
    },
    Slider: {
      component: ElSlider,
      ...(sk ? { skeleton: sk.SliderSkeleton } : {}),
      contract: {
        content: 'none',
        props: {
          value: { type: 'number', default: 0 },
          label: text,
          min: { type: 'number', default: 0 },
          max: { type: 'number', default: 100 },
          step: { type: 'number', min: 0.001, default: 1 },
          showInput: flag
        },
        model: { prop: 'value', event: 'change' },
        events: { change: { type: 'number' } }
      },
      props: { value: 'modelValue', label: 'ariaLabel' },
      events: { change: 'update:modelValue' }
    },
    Rate: {
      component: ElRate,
      ...(sk ? { skeleton: sk.RateSkeleton } : {}),
      contract: {
        content: 'none',
        props: { value: { type: 'integer', min: 0, max: 5, default: 0 }, label: text, showScore: flag },
        model: { prop: 'value', event: 'change' },
        events: { change: { type: 'integer', min: 0, max: 5 } }
      },
      props: { value: 'modelValue', label: 'ariaLabel' },
      events: { change: 'update:modelValue' }
    }
  }
}

export function buildInputComponents(sk: ElementSkeletonSet | undefined): Record<string, ExplicitRegistration> {
  return {
    ...buildRangeComponents(sk),
    Checkbox: {
      component: ElCheckbox,
      preview: false,
      ...(sk ? { skeleton: sk.CheckboxSkeleton } : {}),
      contract: { content: 'inline', props: { checked: flag, label: text }, model: { prop: 'checked', event: 'change' }, events: { change: flag } },
      props: { checked: 'modelValue', label: 'ariaLabel' },
      events: { change: 'update:modelValue' }
    },
    Switch: {
      component: ElementSwitchView,
      ...(sk ? { skeleton: sk.SwitchSkeleton } : {}),
      contract: {
        content: 'inline',
        props: { checked: flag, label: text, activeText: text, inactiveText: text },
        model: { prop: 'checked', event: 'change' },
        events: { change: flag }
      },
      props: { checked: 'modelValue' },
      events: { change: 'update:modelValue' }
    },
    TextField: {
      component: ElementTextFieldView,
      ...(sk ? { skeleton: sk.InputSkeleton } : {}),
      contract: {
        content: 'none',
        props: { value: { ...text, default: '' }, label: text, placeholder: text, multiline: flag },
        model: { prop: 'value', event: 'change' },
        events: { change: text }
      },
      props: { value: 'modelValue' },
      events: { change: 'update:modelValue' }
    },
    Button: {
      component: ElementButtonView,
      ...(sk ? { skeleton: sk.ButtonSkeleton } : {}),
      contract: { content: 'inline', props: { tone, plain: flag }, events: { press: { type: 'object', fields: {} } } }
    }
  }
}
