import { createElement as h, type ComponentType, type CSSProperties } from 'react'
import type { Json } from '@intelligent-md/core'
import { formatMessage, type RendererMessages } from './messages.ts'

export type SkeletonProps = {
  name: string
  props?: Record<string, Json>
  messages?: RendererMessages
}

export type SkeletonOption = boolean | ComponentType<SkeletonProps>

const containerStyle: CSSProperties = {
  borderRadius: '14px',
  border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
  padding: '16px 18px',
  marginBlock: '12px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px'
}

const barStyle = (width: string, height = '12px'): CSSProperties => ({
  width,
  height,
  borderRadius: '6px',
  background: 'color-mix(in srgb, currentColor 14%, transparent)'
})

export function DefaultSkeleton({ name, messages }: SkeletonProps) {
  const label = formatMessage(messages?.loading, name, 'Loading ' + name)
  return h(
    'div',
    { className: 'imd-skeleton', role: 'status', 'aria-busy': 'true', 'aria-label': label, style: containerStyle },
    h('span', { key: '0', className: 'imd-skel', style: barStyle('38%', '15px') }),
    h('span', { key: '1', className: 'imd-skel', style: barStyle('92%') }),
    h('span', { key: '2', className: 'imd-skel', style: barStyle('68%') })
  )
}
