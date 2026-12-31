import { defineComponent, h, type PropType } from 'vue'
import { resolveSelection, type SelectOption } from '@intelligent-md/preset-contract'
import { hasSlotContent, UButton, UCheckbox, UInput, UInputNumber, USelect, USlider, USwitch, UTextarea, UToggle } from './primitives.ts'

type ButtonVariant = 'primary' | 'secondary' | 'ghost'
type NuxtColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
type NuxtSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export type NuxtUIControlLabels = {
  value: string
  progress: string
  meter: string
  select: string
}

const buttonVariants: Record<ButtonVariant, 'solid' | 'outline' | 'ghost'> = {
  primary: 'solid',
  secondary: 'outline',
  ghost: 'ghost'
}

function updateFiniteNumber(emit: (event: 'change', value: number) => void) {
  return (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) emit('change', value)
  }
}

export function createNuxtSliderView(defaultLabel: string) {
  return defineComponent({
    name: 'NuxtSliderView',
    inheritAttrs: false,
    props: {
      label: String,
      value: { type: Number, default: 0 },
      min: Number,
      max: Number,
      step: Number,
      disabled: Boolean,
      tooltip: Boolean,
      color: String as PropType<NuxtColor>
    },
    emits: ['change'],
    setup(props, { emit }) {
      return () => {
        const slider = h(USlider, {
          'aria-label': props.label ?? defaultLabel,
          modelValue: props.value,
          min: props.min,
          max: props.max,
          step: props.step,
          disabled: props.disabled,
          tooltip: props.tooltip,
          color: props.color,
          'onUpdate:modelValue': updateFiniteNumber(emit)
        })
        if (!props.label) return slider
        return h('div', { class: 'imd-nuxt-slider-wrap' }, [
          h('div', { class: 'imd-nuxt-meter-row' }, [
            h('span', props.label),
            h('output', { class: 'imd-nuxt-num' }, String(props.value))
          ]),
          slider
        ])
      }
    }
  })
}

export function createNuxtKitSlider(defaultLabel: string) {
  return defineComponent({
    name: 'NuxtKitSlider',
    inheritAttrs: false,
    props: {
      label: String,
      value: { type: Number, default: 0 },
      min: Number,
      max: Number,
      step: Number,
      disabled: Boolean
    },
    emits: ['change'],
    setup(props, { attrs, emit }) {
      return () => h(USlider, {
        class: attrs.class,
        'aria-label': props.label ?? defaultLabel,
        modelValue: props.value,
        min: props.min,
        max: props.max,
        step: props.step,
        disabled: props.disabled,
        'onUpdate:modelValue': updateFiniteNumber(emit)
      })
    }
  })
}

export function createNuxtNumberFieldView(defaultLabel: string) {
  return defineComponent({
    name: 'NuxtNumberFieldView',
    inheritAttrs: false,
    props: {
      label: String,
      value: Number,
      min: Number,
      max: Number,
      step: Number,
      disabled: Boolean,
      size: String as PropType<NuxtSize>
    },
    emits: ['change'],
    setup(props, { attrs, emit }) {
      return () => h(UInputNumber, {
        class: attrs.class,
        'aria-label': props.label ?? defaultLabel,
        modelValue: props.value,
        min: props.min,
        max: props.max,
        step: props.step,
        disabled: props.disabled,
        size: props.size,
        // Keep the last shared numeric value while the input is temporarily cleared during editing.
        'onUpdate:modelValue': updateFiniteNumber(emit)
      })
    }
  })
}

export const NuxtTextFieldView = defineComponent({
  name: 'NuxtTextFieldView',
  inheritAttrs: false,
  props: {
    label: String,
    value: { type: String, default: '' },
    placeholder: String,
    multiline: Boolean,
    disabled: Boolean
  },
  emits: ['change'],
  setup(props, { emit }) {
    return () => {
      const common = {
        class: 'imd-nuxt-field',
        'aria-label': props.label,
        modelValue: props.value,
        placeholder: props.placeholder,
        disabled: props.disabled,
        'onUpdate:modelValue': (next: unknown) => emit('change', String(next ?? ''))
      }
      return props.multiline ? h(UTextarea<string>, common) : h(UInput<string, Record<string, never>>, common)
    }
  }
})

export function createNuxtSelectView(defaultPlaceholder: string) {
  return defineComponent({
    name: 'NuxtSelectView',
    inheritAttrs: false,
    props: {
      options: { type: Array as PropType<SelectOption[]>, required: true },
      value: String,
      label: String,
      placeholder: String,
      disabled: Boolean
    },
    emits: ['change'],
    setup(props, { emit }) {
      return () => {
        const placeholder = props.placeholder ?? defaultPlaceholder
        const selection = resolveSelection(props.options, props.value)
        return h(USelect, {
          class: 'imd-nuxt-select',
          'aria-label': props.label || placeholder,
          items: selection.items,
          modelValue: selection.value,
          placeholder,
          disabled: props.disabled,
          'onUpdate:modelValue': (next: unknown) => emit('change', typeof next === 'string' ? next : '')
        })
      }
    }
  })
}

export const NuxtCheckboxView = defineComponent({
  name: 'NuxtCheckboxView',
  inheritAttrs: false,
  props: {
    checked: Boolean,
    label: String,
    disabled: Boolean
  },
  emits: ['change'],
  setup(props, { emit, slots }) {
    return () => {
      const content = slots.default?.()
      const checkboxProps = {
        'aria-label': props.label,
        modelValue: props.checked,
        disabled: props.disabled,
        'onUpdate:modelValue': (next: unknown) => emit('change', next === true)
      }
      return hasSlotContent(content)
        ? h(UCheckbox, checkboxProps, { label: () => content })
        : h(UCheckbox, checkboxProps)
    }
  }
})

export const NuxtTaskCheckbox = defineComponent({
  name: 'NuxtTaskCheckbox',
  inheritAttrs: false,
  props: {
    checked: { type: Boolean, default: false },
    disabled: { type: Boolean, default: true }
  },
  setup: props => () => h(UCheckbox, {
    class: 'imd-nuxt-task-checkbox',
    modelValue: props.checked,
    disabled: props.disabled,
    tabindex: -1
  })
})

export const NuxtSwitchView = defineComponent({
  name: 'NuxtSwitchView',
  inheritAttrs: false,
  props: {
    checked: Boolean,
    label: String,
    disabled: Boolean
  },
  emits: ['change'],
  setup(props, { emit, slots }) {
    return () => {
      const content = slots.default?.()
      const switchProps = {
        'aria-label': props.label,
        modelValue: props.checked,
        disabled: props.disabled,
        'onUpdate:modelValue': (next: unknown) => emit('change', next === true)
      }
      return hasSlotContent(content)
        ? h(USwitch, switchProps, { label: () => content })
        : h(USwitch, switchProps)
    }
  }
})

export const NuxtToggleView = defineComponent({
  name: 'NuxtToggleView',
  inheritAttrs: false,
  props: {
    pressed: Boolean,
    disabled: Boolean
  },
  emits: ['change'],
  setup(props, { emit, slots }) {
    return () => h(UToggle, {
      modelValue: props.pressed,
      disabled: props.disabled,
      color: 'neutral',
      variant: 'outline',
      activeColor: 'primary',
      activeVariant: 'solid',
      'onUpdate:modelValue': (next: unknown) => emit('change', next === true)
    }, slots)
  }
})

export const NuxtButtonView = defineComponent({
  name: 'NuxtButtonView',
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<ButtonVariant>, default: 'secondary' },
    color: String as PropType<NuxtColor>,
    size: String as PropType<NuxtSize>,
    block: Boolean,
    disabled: Boolean
  },
  emits: ['press'],
  setup(props, { attrs, emit, slots }) {
    return () => h(UButton, {
      type: 'button',
      class: attrs.class,
      style: attrs.style,
      variant: buttonVariants[props.variant],
      color: props.color,
      size: props.size,
      block: props.block,
      disabled: props.disabled,
      onClick: () => emit('press')
    }, slots)
  }
})
