import { defineComponent, h, type Component, type PropType } from 'vue'
import type { Json } from '@intelligent-md/core'
import { formatMessage, type RendererMessages } from './messages.ts'

export type SkeletonOption = boolean | Component

const containerStyle = {
  borderRadius: '14px',
  border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
  padding: '16px 18px',
  marginBlock: '12px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px'
} as const

const barStyle = (width: string, height = '12px') => ({
  width,
  height,
  borderRadius: '6px',
  background: 'color-mix(in srgb, currentColor 14%, transparent)'
})

export const DefaultSkeleton = defineComponent({
  name: 'IntelligentSkeleton',
  props: {
    name: { type: String, required: true },
    props: { type: Object as PropType<Record<string, Json>>, default: () => ({}) },
    messages: Object as PropType<RendererMessages>
  },
  setup(props) {
    return () => {
      const label = formatMessage(props.messages?.loading, props.name, 'Loading ' + props.name)
      return h('div', { class: 'imd-skeleton', role: 'status', 'aria-busy': 'true', 'aria-label': label, style: containerStyle }, [
        h('span', { class: 'imd-skel', style: barStyle('38%', '15px') }),
        h('span', { class: 'imd-skel', style: barStyle('92%') }),
        h('span', { class: 'imd-skel', style: barStyle('68%') })
      ])
    }
  }
})
