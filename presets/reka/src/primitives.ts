import { defineComponent, h, type PropType } from 'vue'
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionRoot,
  AccordionTrigger,
  CheckboxIndicator,
  CheckboxRoot,
  ProgressIndicator,
  ProgressRoot,
  Separator,
  SliderRange,
  SliderRoot,
  SliderThumb,
  SliderTrack,
  SwitchRoot,
  SwitchThumb,
  Toggle
} from 'reka-ui'

export type RekaLabels = {
  value: string
  progress: string
}

export const defaultRekaLabels: RekaLabels = {
  value: 'Value',
  progress: 'Progress'
}

export function createRekaSliderView(defaultLabel: string) {
  return defineComponent({
    name: 'RekaSliderView',
    props: {
      modelValue: { type: Array as PropType<number[]>, required: true },
      label: { type: String, default: defaultLabel },
      min: Number,
      max: Number,
      step: Number,
      disabled: Boolean
    },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () => h('div', { class: 'imd-rk-slider-wrap' }, [
        h('div', { class: 'imd-rk-slider-meta' }, [
          h('span', props.label),
          h('output', String(props.modelValue[0] ?? 0))
        ]),
        h(SliderRoot, {
          class: 'imd-rk-slider',
          min: props.min,
          max: props.max,
          step: props.step,
          modelValue: props.modelValue,
          disabled: props.disabled,
          'onUpdate:modelValue': (xs: number[] | undefined) => emit('update:modelValue', xs)
        }, () => [
          h(SliderTrack, { class: 'imd-rk-slider-track' }, () => h(SliderRange, { class: 'imd-rk-slider-range' })),
          h(SliderThumb, { class: 'imd-rk-slider-thumb', 'aria-label': props.label })
        ])
      ])
    }
  })
}

export const RekaSliderView = createRekaSliderView(defaultRekaLabels.value)

export function createRekaProgressBarView(defaultLabel: string) {
  return defineComponent({
    name: 'RekaProgressBarView',
    props: {
      value: { type: Number, default: 0 },
      label: { type: String, default: defaultLabel }
    },
    setup(props) {
      return () => {
        const clamped = Math.max(0, Math.min(100, props.value))
        return h('div', { class: 'imd-rk-progress-wrap' }, [
          h('div', { class: 'imd-rk-slider-meta' }, [
            h('span', props.label),
            h('output', Math.round(clamped) + '%')
          ]),
          h(ProgressRoot, { class: 'imd-rk-progress', modelValue: clamped, max: 100, 'aria-label': props.label }, () =>
            h(ProgressIndicator, {
              class: 'imd-rk-progress-bar',
              style: { transform: `translateX(-${100 - clamped}%)` }
            }))
        ])
      }
    }
  })
}

export const RekaProgressBarView = createRekaProgressBarView(defaultRekaLabels.progress)

export const RekaCheckboxView = defineComponent({
  name: 'RekaCheckboxView',
  props: { checked: Boolean },
  emits: ['update:checked'],
  setup(props, { emit, slots }) {
    return () => h('label', { class: 'imd-rk-choice' }, [
      h(CheckboxRoot, {
        class: 'imd-rk-checkbox',
        modelValue: props.checked,
        'onUpdate:modelValue': (value: unknown) => emit('update:checked', value === true)
      }, () => h(CheckboxIndicator, { class: 'imd-rk-checkbox-mark' }, () => '✓')),
      h('span', slots.default?.())
    ])
  }
})

export const RekaTaskCheckbox = defineComponent({
  name: 'RekaTaskCheckbox',
  props: {
    checked: { type: Boolean, default: false },
    disabled: { type: Boolean, default: true }
  },
  setup(props) {
    return () => h(CheckboxRoot, {
      class: 'imd-rk-checkbox imd-rk-task-checkbox',
      modelValue: props.checked,
      disabled: props.disabled,
      tabindex: -1
    }, () => h(CheckboxIndicator, { class: 'imd-rk-checkbox-mark' }, () => '✓'))
  }
})

export const RekaSwitchView = defineComponent({
  name: 'RekaSwitchView',
  props: { checked: Boolean },
  emits: ['update:checked'],
  setup(props, { emit, slots }) {
    return () => h('label', { class: 'imd-rk-choice imd-rk-switch-row' }, [
      h(SwitchRoot, {
        class: 'imd-rk-switch',
        modelValue: props.checked,
        'onUpdate:modelValue': (value: unknown) => emit('update:checked', value === true)
      }, () => h(SwitchThumb, { class: 'imd-rk-switch-thumb' })),
      h('span', slots.default?.())
    ])
  }
})

export const RekaToggleView = defineComponent({
  name: 'RekaToggleView',
  props: { pressed: Boolean },
  emits: ['update:pressed'],
  setup(props, { emit, slots }) {
    return () => h(Toggle, {
      class: 'imd-rk-toggle',
      modelValue: props.pressed,
      'onUpdate:modelValue': (value: boolean) => emit('update:pressed', value)
    }, () => slots.default?.())
  }
})

export const RekaDividerView = defineComponent({
  name: 'RekaDividerView',
  setup: () => () => h(Separator, { class: 'imd-rk-sep', decorative: true })
})

export const RekaAccordionView = defineComponent({
  name: 'RekaAccordionView',
  props: { defaultOpen: String },
  setup(props, { slots }) {
    return () => h(AccordionRoot, {
      class: 'imd-rk-accordion',
      type: 'multiple',
      collapsible: true,
      defaultValue: props.defaultOpen ? [props.defaultOpen] : undefined
    }, () => slots.default?.())
  }
})

export const RekaAccordionItemView = defineComponent({
  name: 'RekaAccordionItemView',
  props: {
    value: { type: String, required: true },
    title: { type: String, required: true }
  },
  setup(props, { slots }) {
    return () => h(AccordionItem, { class: 'imd-rk-acc-item', value: props.value }, () => [
      h(AccordionHeader, { class: 'imd-rk-acc-header' }, () =>
        h(AccordionTrigger, { class: 'imd-rk-acc-trigger' }, () => [
          h('span', props.title),
          h('span', { class: 'imd-rk-acc-chevron', 'aria-hidden': 'true' }, '▾')
        ])),
      h(AccordionContent, { class: 'imd-rk-acc-content' }, () =>
        h('div', { class: 'imd-rk-acc-body' }, slots.default?.()))
    ])
  }
})

export const RekaCardView = defineComponent({
  name: 'RekaCardView',
  props: { title: String },
  setup(props, { slots }) {
    return () => h('section', { class: 'imd-rk-card' }, [
      props.title && h('h3', { class: 'imd-rk-card-title' }, props.title),
      slots.default?.()
    ])
  }
})

export const RekaButtonView = defineComponent({
  name: 'RekaButtonView',
  props: {
    disabled: Boolean,
    variant: String as PropType<'primary' | 'secondary' | 'ghost'>
  },
  emits: ['click'],
  setup(props, { emit, slots }) {
    return () => h('button', {
      type: 'button',
      class: [
        'imd-rk-btn',
        props.variant === 'primary' && 'imd-rk-btn-primary',
        props.variant === 'ghost' && 'imd-rk-btn-ghost'
      ],
      disabled: props.disabled,
      onClick: (event: MouseEvent) => emit('click', event)
    }, slots.default?.())
  }
})

export const RekaMarkdownTable = defineComponent({
  name: 'RekaMarkdownTable',
  setup(_, { slots }) {
    return () => h('div', { class: 'imd-rk-table-wrap' }, [
      h('table', { class: 'imd-rk-table' }, slots.default?.())
    ])
  }
})
