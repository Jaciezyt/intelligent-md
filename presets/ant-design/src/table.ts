import {
  Children,
  createElement as h,
  Fragment,
  isValidElement,
  type CSSProperties,
  type ReactElement,
  type ReactNode
} from 'react'
import { Table, theme } from 'antd'

type ColumnAlign = 'left' | 'center' | 'right'

type ExtractedColumn = {
  header: ReactNode
  align: ColumnAlign
}

type ExtractedRow = {
  key: string
  cells: ReactNode[]
}

type ElementWithChildren = ReactElement<{
  children?: ReactNode
  align?: unknown
  style?: CSSProperties
}>

function flattenElements(nodes: ReactNode): ElementWithChildren[] {
  const out: ElementWithChildren[] = []
  Children.forEach(nodes, child => {
    if (!isValidElement(child)) return
    const element = child as ElementWithChildren
    if (element.type === Fragment) out.push(...flattenElements(element.props.children))
    else out.push(element)
  })
  return out
}

function alignOf(cell: ElementWithChildren): ColumnAlign {
  const raw = cell.props.style?.textAlign ?? cell.props.align
  if (raw === 'center' || raw === 'right' || raw === 'left') return raw
  return 'left'
}

function extractTableElements(root: ReactNode): { columns: ExtractedColumn[]; rows: ExtractedRow[] } {
  const sections = flattenElements(root)
  const headRows: ElementWithChildren[] = []
  const bodyRows: ElementWithChildren[] = []
  for (const node of sections) {
    if (node.type === 'thead') headRows.push(...flattenElements(node.props.children).filter(n => n.type === 'tr'))
    else if (node.type === 'tbody') bodyRows.push(...flattenElements(node.props.children).filter(n => n.type === 'tr'))
    else if (node.type === 'tr') bodyRows.push(node)
  }

  let headerRow: ElementWithChildren | undefined = headRows[0]
  if (!headerRow && bodyRows.length > 0) {
    const firstCells = flattenElements(bodyRows[0].props.children)
    if (firstCells.length > 0 && firstCells.every(c => c.type === 'th')) {
      headerRow = bodyRows.shift()
    }
  }

  const columns: ExtractedColumn[] = headerRow
    ? flattenElements(headerRow.props.children)
      .filter(n => n.type === 'th' || n.type === 'td')
      .map(cell => ({ header: cell.props.children, align: alignOf(cell) }))
    : []

  const rows: ExtractedRow[] = bodyRows.map((tr, index) => ({
    key: String(index),
    cells: flattenElements(tr.props.children)
      .filter(n => n.type === 'td' || n.type === 'th')
      .map(cell => cell.props.children)
  }))

  return { columns, rows }
}

export function AntStyledTable({ children }: { children?: ReactNode }) {
  const { token } = theme.useToken()
  const style = {
    '--imd-antd-table-border': token.colorBorderSecondary,
    '--imd-antd-table-bg': token.colorBgContainer,
    '--imd-antd-table-head-bg': token.colorFillAlter,
    '--imd-antd-table-stripe': token.colorFillQuaternary,
    '--imd-antd-table-text': token.colorText,
    '--imd-antd-table-radius': `${token.borderRadiusLG}px`
  } as CSSProperties
  return h('div', { className: 'imd-antd-table-wrap', style },
    h('table', { className: 'imd-antd-table' }, children))
}

export function AntMarkdownTable({ children }: { children?: ReactNode }) {
  const { columns, rows } = extractTableElements(children)
  if (!columns.length) return h(AntStyledTable, null, children)
  return h(Table<ExtractedRow>, {
    className: 'imd-antd-data-table',
    dataSource: rows,
    pagination: false,
    bordered: true,
    size: 'middle',
    scroll: { x: 'max-content' },
    columns: columns.map((col, idx) => ({
      key: String(idx),
      title: col.header,
      align: col.align,
      render: (_value: unknown, row: ExtractedRow) => row.cells[idx] ?? null
    }))
  })
}
