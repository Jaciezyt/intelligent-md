import type { ComponentContract } from '@intelligent-md/core'

const spacing = (value: 'none' | 'md') => ({
  type: 'enum',
  values: ['none', 'xs', 'sm', 'md', 'lg', 'xl'],
  default: value
} as const)
const gap = spacing('md')
const justify = { type: 'enum', values: ['start', 'center', 'end', 'between', 'around', 'evenly'], default: 'start' } as const
const align = (value: 'stretch' | 'center') => ({
  type: 'enum',
  values: ['start', 'center', 'end', 'stretch'],
  default: value
} as const)

// Only the renderer assigns lengths, breakpoints and platform-specific views.
export const layouts = {
  Stack: { content: 'blocks', props: { gap, align: align('stretch'), justify } },
  Row: { content: 'blocks', props: { gap, align: align('center'), justify, wrap: { type: 'boolean', default: true } } },
  Grid: { content: 'blocks', props: { gap, columns: { type: 'integer', min: 1, max: 6, default: 1 } } },
  Box: { content: 'blocks', props: {
    padding: spacing('none'),
    width: { type: 'enum', values: ['auto', 'full', 'fit'], default: 'auto' }
  } },
  Spacer: { content: 'none', props: { size: spacing('none') } },
  Divider: { content: 'none', props: {} }
} as const satisfies Record<string, Pick<ComponentContract, 'content' | 'props'>>

export type LayoutName = keyof typeof layouts
