import { defineComponent, h, type PropType } from 'vue'
import { SliderRoot, SliderTrack, SliderRange, SliderThumb } from 'reka-ui'
import type { Registration } from '@intelligent-md/runtime'

// One logical value corresponds to exactly one thumb. Never silently truncate a range.
export const AppRekaSlider = defineComponent({
  name: 'AppRekaSlider',
  props: {
    modelValue: { type: Array as PropType<number[]>, required: true },
    label: { type: String, default: '数值' },
    min: Number, max: Number, step: Number, disabled: Boolean
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h(SliderRoot, {
      class: 'imd-slider', min: props.min, max: props.max, step: props.step,
      modelValue: props.modelValue, disabled: props.disabled,
      'onUpdate:modelValue': (xs: number[] | undefined) => emit('update:modelValue', xs)
    }, () => [
      h(SliderTrack, { class: 'imd-track' }, () => h(SliderRange, { class: 'imd-range' })),
      h(SliderThumb, { class: 'imd-thumb', 'aria-label': props.label })
    ])
  }
})

export const rekaSlider = {
  component: AppRekaSlider,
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
