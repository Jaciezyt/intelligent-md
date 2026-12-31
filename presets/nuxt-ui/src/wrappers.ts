import { defineComponent, h, type PropType } from 'vue'
import { hasSlotContent, UAlert, UBadge, UCard, UInputRating, UProgress, USeparator } from './primitives.ts'

type Tone = 'neutral' | 'info' | 'success' | 'danger' | 'warning' | 'primary'
type StatusTone = 'primary' | 'success' | 'warning' | 'danger' | 'info'
type NuxtColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
type NuxtProgressSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'
type NuxtBadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const toneColors: Record<Tone, NuxtColor> = {
  neutral: 'neutral',
  primary: 'primary',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'error'
}

function measureBar(
  role: 'progressbar' | 'meter',
  label: string,
  value: number,
  color?: NuxtColor,
  size?: NuxtProgressSize
) {
  return h('div', {
    role,
    'aria-label': label,
    'aria-valuenow': value,
    'aria-valuemin': 0,
    'aria-valuemax': 100
  }, [
    h(UProgress, {
      modelValue: value,
      color,
      size,
      'aria-hidden': true
    })
  ])
}

export const NuxtCardView = defineComponent({
  name: 'NuxtCardView',
  inheritAttrs: false,
  props: {
    title: String,
    description: String,
    variant: String as PropType<'outline' | 'solid' | 'soft' | 'subtle'>
  },
  setup(props, { slots }) {
    return () => h(UCard, {
      title: props.title,
      description: props.description,
      variant: props.variant,
      class: 'imd-nuxt-card'
    }, slots)
  }
})

export const NuxtDividerView = defineComponent({
  name: 'NuxtDividerView',
  inheritAttrs: false,
  props: {
    type: String as PropType<'solid' | 'dashed' | 'dotted'>,
    label: String
  },
  setup: props => () => h(USeparator, {
    decorative: false,
    type: props.type,
    label: props.label
  })
})

export const NuxtAlertView = defineComponent({
  name: 'NuxtAlertView',
  inheritAttrs: false,
  props: {
    title: String,
    tone: { type: String as PropType<'neutral' | 'info' | 'success' | 'warning' | 'danger'>, default: 'info' },
    variant: { type: String as PropType<'soft' | 'solid' | 'outline' | 'subtle'>, default: 'soft' },
    close: Boolean
  },
  setup(props, { slots }) {
    return () => {
      const content = slots.default?.()
      const alertProps = {
        title: props.title,
        color: toneColors[props.tone],
        variant: props.variant,
        close: props.close
      }
      return hasSlotContent(content)
        ? h(UAlert, alertProps, { description: () => content })
        : h(UAlert, alertProps)
    }
  }
})

export const NuxtBadgeView = defineComponent({
  name: 'NuxtBadgeView',
  inheritAttrs: false,
  props: {
    tone: { type: String as PropType<Tone>, default: 'neutral' },
    variant: { type: String as PropType<'soft' | 'outline' | 'solid' | 'subtle'>, default: 'soft' },
    size: String as PropType<NuxtBadgeSize>
  },
  setup(props, { slots }) {
    return () => h(UBadge, {
      color: toneColors[props.tone],
      variant: props.variant,
      size: props.size,
      class: 'imd-nuxt-badge'
    }, slots)
  }
})

export function createNuxtProgressBarView(defaultLabel: string) {
  return defineComponent({
    name: 'NuxtProgressBarView',
    inheritAttrs: false,
    props: {
      value: { type: Number, default: 0 },
      label: String,
      color: String as PropType<NuxtColor>,
      size: String as PropType<NuxtProgressSize>
    },
    setup: props => () => {
      const bar = measureBar('progressbar', props.label ?? defaultLabel, props.value, props.color, props.size)
      if (!props.label) return bar
      return h('div', { class: 'imd-nuxt-progress-wrap' }, [
        h('div', { class: 'imd-nuxt-meter-row' }, [
          h('span', props.label),
          h('span', { class: 'imd-nuxt-num' }, `${props.value}%`)
        ]),
        bar
      ])
    }
  })
}

export function createNuxtMeterView(defaultLabel: string) {
  return defineComponent({
    name: 'NuxtMeterView',
    inheritAttrs: false,
    props: {
      value: { type: Number, default: 0 },
      label: String
    },
    setup: props => () => {
      const bar = measureBar('meter', props.label ?? defaultLabel, props.value, 'neutral')
      if (!props.label) return bar
      return h('div', { class: 'imd-nuxt-meter-wrap' }, [
        h('div', { class: 'imd-nuxt-meter-row' }, [
          h('span', props.label),
          h('span', { class: 'imd-nuxt-num' }, `${props.value}%`)
        ]),
        bar
      ])
    }
  })
}

export const NuxtRateView = defineComponent({
  name: 'NuxtRateView',
  inheritAttrs: false,
  props: {
    value: { type: Number, default: 0 },
    label: String,
    showScore: Boolean,
    disabled: Boolean
  },
  emits: ['change'],
  setup(props, { emit }) {
    return () => {
      const rating = h(UInputRating, {
        'aria-label': props.label,
        modelValue: props.value,
        length: 5,
        disabled: props.disabled,
        'onUpdate:modelValue': (next: unknown) => {
          if (typeof next === 'number' && Number.isFinite(next)) emit('change', Math.round(next))
        }
      })
      if (!props.showScore) return rating
      return h('span', { class: 'imd-nuxt-rate-wrap' }, [
        rating,
        h('span', { class: 'imd-nuxt-rate-score imd-nuxt-num' }, String(props.value))
      ])
    }
  }
})

export const NuxtTimelineView = defineComponent({
  name: 'NuxtTimelineView',
  inheritAttrs: false,
  setup: (_, { slots }) => () => h('ol', { class: 'imd-nuxt-timeline' }, slots.default?.())
})

export const NuxtTimelineItemView = defineComponent({
  name: 'NuxtTimelineItemView',
  inheritAttrs: false,
  props: {
    timestamp: String,
    tone: { type: String as PropType<StatusTone>, default: 'primary' },
    hollow: Boolean
  },
  setup(props, { slots }) {
    return () => h('li', {
      class: 'imd-nuxt-timeline-item',
      'data-tone': props.tone,
      'data-hollow': props.hollow ? '' : undefined
    }, [
      h('span', { class: 'imd-nuxt-timeline-tail', 'aria-hidden': 'true' }),
      h('span', { class: 'imd-nuxt-timeline-dot', 'aria-hidden': 'true' }),
      h('div', { class: 'imd-nuxt-timeline-body' }, [
        props.timestamp ? h('div', { class: 'imd-nuxt-timeline-timestamp' }, props.timestamp) : null,
        h('div', { class: 'imd-nuxt-timeline-content' }, slots.default?.())
      ])
    ])
  }
})
