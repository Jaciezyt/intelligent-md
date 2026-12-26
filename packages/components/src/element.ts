import { ElSlider } from 'element-plus'
import type { Registration } from '@intelligent-md/runtime'

export const elementSlider = {
  component: ElSlider,
  props: { value: 'modelValue', label: 'ariaLabel' },
  events: { change: 'update:modelValue' }
} satisfies Registration
