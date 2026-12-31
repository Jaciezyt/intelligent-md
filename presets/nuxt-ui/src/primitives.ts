import { Comment, defineAsyncComponent, isVNode, Text, type VNodeChild } from 'vue'

// The Nuxt module or Vite plugin provides SFC transforms and theme aliases.
// Keep contract registration and prompt generation usable in plain Node.
export const UAlert = defineAsyncComponent(() => import('@nuxt/ui/components/Alert.vue'))
export const UBadge = defineAsyncComponent(() => import('@nuxt/ui/components/Badge.vue'))
export const UButton = defineAsyncComponent(() => import('@nuxt/ui/components/Button.vue'))
export const UCard = defineAsyncComponent(() => import('@nuxt/ui/components/Card.vue'))
export const UCheckbox = defineAsyncComponent(() => import('@nuxt/ui/components/Checkbox.vue'))
export const UInput = defineAsyncComponent(() => import('@nuxt/ui/components/Input.vue'))
export const UInputNumber = defineAsyncComponent(() => import('@nuxt/ui/components/InputNumber.vue'))
export const UInputRating = defineAsyncComponent(() => import('@nuxt/ui/components/InputRating.vue'))
export const UProgress = defineAsyncComponent(() => import('@nuxt/ui/components/Progress.vue'))
export const USelect = defineAsyncComponent(() => import('@nuxt/ui/components/Select.vue'))
export const USeparator = defineAsyncComponent(() => import('@nuxt/ui/components/Separator.vue'))
export const USlider = defineAsyncComponent(() => import('@nuxt/ui/components/Slider.vue'))
export const USwitch = defineAsyncComponent(() => import('@nuxt/ui/components/Switch.vue'))
export const UTextarea = defineAsyncComponent(() => import('@nuxt/ui/components/Textarea.vue'))
export const UToggle = defineAsyncComponent(() => import('@nuxt/ui/components/Toggle.vue'))

export function hasSlotContent(nodes: VNodeChild[] | undefined): boolean {
  if (!nodes?.length) return false
  return nodes.some(node => {
    if (typeof node === 'string') return node.trim().length > 0
    if (typeof node === 'number') return true
    if (isVNode(node)) {
      if (node.type === Comment) return false
      if (node.type === Text) return typeof node.children === 'string' && node.children.trim().length > 0
      return true
    }
    return false
  })
}
