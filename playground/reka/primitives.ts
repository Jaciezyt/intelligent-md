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
import type { Registration } from '@intelligent-md/runtime'

export const RekaSliderView = defineComponent({
  name: 'RekaSliderView',
  props: {
    modelValue: { type: Array as PropType<number[]>, required: true },
    label: { type: String, default: '数值' },
    min: Number,
    max: Number,
    step: Number,
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', { class: 'rk-slider-wrap' }, [
      h('div', { class: 'rk-slider-meta' }, [
        h('span', props.label),
        h('output', String(props.modelValue[0] ?? 0))
      ]),
      h(SliderRoot, {
        class: 'rk-slider',
        min: props.min,
        max: props.max,
        step: props.step,
        modelValue: props.modelValue,
        disabled: props.disabled,
        'onUpdate:modelValue': (xs: number[] | undefined) => emit('update:modelValue', xs)
      }, () => [
        h(SliderTrack, { class: 'rk-slider-track' }, () => h(SliderRange, { class: 'rk-slider-range' })),
        h(SliderThumb, { class: 'rk-slider-thumb', 'aria-label': props.label })
      ])
    ])
  }
})

export const rekaSlider = {
  component: RekaSliderView,
  props: { value: 'modelValue' },
  events: { change: 'update:modelValue' },
  encode: { value: (n: number) => [n] },
  decode: {
    change(xs: unknown): number {
      if (!Array.isArray(xs) || xs.length !== 1 || !Number.isFinite(xs[0])) {
        throw new TypeError('Expected one finite number')
      }
      return xs[0]
    }
  }
} satisfies Registration

export const RekaProgressView = defineComponent({
  name: 'RekaProgressView',
  props: {
    value: { type: Number, default: 0 },
    label: { type: String, default: '进度' }
  },
  setup(props) {
    return () => {
      const clamped = Math.max(0, Math.min(100, props.value))
      return h('div', { class: 'rk-progress-wrap' }, [
        h('div', { class: 'rk-slider-meta' }, [
          h('span', props.label),
          h('output', Math.round(clamped) + '%')
        ]),
        h(ProgressRoot, { class: 'rk-progress', modelValue: clamped, max: 100, 'aria-label': props.label }, () =>
          h(ProgressIndicator, {
            class: 'rk-progress-bar',
            style: { transform: `translateX(-${100 - clamped}%)` }
          }))
      ])
    }
  }
})

export const RekaCheckboxView = defineComponent({
  name: 'RekaCheckboxView',
  props: { checked: Boolean },
  emits: ['update:checked'],
  setup(props, { emit, slots }) {
    return () => h('label', { class: 'rk-choice' }, [
      h(CheckboxRoot, {
        class: 'rk-checkbox',
        modelValue: props.checked,
        'onUpdate:modelValue': (value: unknown) => emit('update:checked', value === true)
      }, () => h(CheckboxIndicator, { class: 'rk-checkbox-mark' }, () => '✓')),
      h('span', slots.default?.())
    ])
  }
})

export const RekaSwitchView = defineComponent({
  name: 'RekaSwitchView',
  props: { checked: Boolean },
  emits: ['update:checked'],
  setup(props, { emit, slots }) {
    return () => h('label', { class: 'rk-choice rk-switch-row' }, [
      h(SwitchRoot, {
        class: 'rk-switch',
        modelValue: props.checked,
        'onUpdate:modelValue': (value: unknown) => emit('update:checked', value === true)
      }, () => h(SwitchThumb, { class: 'rk-switch-thumb' })),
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
      class: 'rk-toggle',
      modelValue: props.pressed,
      'onUpdate:modelValue': (value: boolean) => emit('update:pressed', value)
    }, () => slots.default?.())
  }
})

export const RekaSeparatorView = defineComponent({
  name: 'RekaSeparatorView',
  setup: () => () => h(Separator, { class: 'rk-sep', decorative: true })
})

export const RekaAccordionView = defineComponent({
  name: 'RekaAccordionView',
  props: { defaultOpen: String },
  setup(props, { slots }) {
    return () => h(AccordionRoot, {
      class: 'rk-accordion',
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
    return () => h(AccordionItem, { class: 'rk-acc-item', value: props.value }, () => [
      h(AccordionHeader, { class: 'rk-acc-header' }, () =>
        h(AccordionTrigger, { class: 'rk-acc-trigger' }, () => [
          h('span', props.title),
          h('span', { class: 'rk-acc-chevron', 'aria-hidden': 'true' }, '▾')
        ])),
      h(AccordionContent, { class: 'rk-acc-content' }, () =>
        h('div', { class: 'rk-acc-body' }, slots.default?.()))
    ])
  }
})

export const RekaCardView = defineComponent({
  name: 'RekaCardView',
  props: { title: String },
  setup(props, { slots }) {
    return () => h('section', { class: 'rk-card' }, [
      props.title && h('h3', { class: 'rk-card-title' }, props.title),
      slots.default?.()
    ])
  }
})

export const RekaButtonView = defineComponent({
  name: 'RekaButtonView',
  props: { disabled: Boolean },
  emits: ['click'],
  setup(props, { emit, slots }) {
    return () => h('button', {
      type: 'button',
      class: 'rk-btn',
      disabled: props.disabled,
      onClick: (event: MouseEvent) => emit('click', event)
    }, slots.default?.())
  }
})
