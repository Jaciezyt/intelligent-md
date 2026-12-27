import { h, type CSSProperties, type VNodeChild } from 'vue'
import type { LayoutName, NodeInfo } from '@intelligent-md/runtime'

const space: Record<string, string> = {
  none: '0px',
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
  xl: '2rem'
}
const justify: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
  around: 'space-around',
  evenly: 'space-evenly'
}
const width: Record<string, string> = { auto: 'auto', fit: 'fit-content', full: '100%' }

// The layout root is itself the flex/grid item. No extra control wrapper around a Spacer.
export function renderLayout(
  name: LayoutName,
  info: Pick<NodeInfo, 'props'> & { key?: string },
  children: VNodeChild[],
  extra?: Record<string, unknown>
) {
  const p = info.props
  const gap = space[String(p.gap)]
  const style: CSSProperties = { boxSizing: 'border-box', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere' }
  const mergedStyle = extra?.style ? [style, extra.style] : style
  const attrs: Record<string, unknown> = { ...extra, key: info.key, 'data-imd-component': name, style: mergedStyle }
  switch (name) {
    case 'Row': case 'Stack':
      style.display = 'flex'
      style.flexDirection = name === 'Row' ? 'row' : 'column'
      style.flexWrap = p.wrap ? 'wrap' : 'nowrap'
      style.alignItems = String(p.align)
      style.justifyContent = justify[String(p.justify)]
      style.gap = gap
      break
    case 'Grid': {
      const raw = Number(p.columns)
      const n = Number.isInteger(raw) && raw >= 1 && raw <= 6 ? raw : 1
      style.display = 'grid'
      style.gap = gap
      // Bound the number of tracks by both the requested count and the available inline size.
      const track = 'min(100%, max(16rem, (100% - ' + (n - 1) + ' * ' + gap + ') / ' + n + '))'
      style.gridTemplateColumns = 'repeat(auto-fill, minmax(' + track + ', 1fr))'
      break
    }
    case 'Box':
      style.padding = space[String(p.padding)]
      style.width = width[String(p.width)]
      break
    case 'Spacer':
      style.flex = '1 0 ' + space[String(p.size)]
      style.minHeight = style.minWidth = space[String(p.size)]
      return h('div', { ...attrs, 'aria-hidden': 'true' })
    case 'Divider':
      style.width = '100%'
      style.margin = '0'
      return h('hr', attrs)
  }
  return h('div', attrs, children)
}
