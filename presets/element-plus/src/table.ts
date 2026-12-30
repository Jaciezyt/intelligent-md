import { Comment, defineComponent, Fragment, h, isVNode, Text, type VNode, type VNodeChild } from 'vue'
import { ElTable, ElTableColumn } from 'element-plus'

type ColumnAlign = 'left' | 'center' | 'right'

type ExtractedColumn = {
  label: string
  header: VNodeChild
  align: ColumnAlign
}

type ExtractedRow = {
  cells: VNodeChild[]
}

function normalizeChildren(input: unknown): VNodeChild[] {
  if (input == null || typeof input === 'boolean') return []
  if (Array.isArray(input)) return input as VNodeChild[]
  if (typeof input === 'object' && 'default' in (input as Record<string, unknown>)) {
    const slot = (input as { default?: () => VNodeChild[] }).default
    return typeof slot === 'function' ? slot() : []
  }
  return [input as VNodeChild]
}

function flattenVNodes(nodes: VNodeChild[]): VNode[] {
  const out: VNode[] = []
  for (const item of nodes) {
    if (Array.isArray(item)) {
      out.push(...flattenVNodes(item))
    } else if (isVNode(item)) {
      if (item.type === Fragment) out.push(...flattenVNodes(normalizeChildren(item.children)))
      else if (item.type !== Comment) out.push(item)
    }
  }
  return out
}

function extractText(input: VNodeChild): string {
  if (typeof input === 'string' || typeof input === 'number') return String(input)
  if (Array.isArray(input)) return input.map(extractText).join('')
  if (isVNode(input)) {
    if (input.type === Text) return typeof input.children === 'string' ? input.children : ''
    if (typeof input.children === 'string') return input.children
    if (Array.isArray(input.children)) return (input.children as VNodeChild[]).map(extractText).join('')
    if (input.children && typeof input.children === 'object' && 'default' in input.children) {
      const slot = (input.children as { default?: () => VNodeChild[] }).default
      return typeof slot === 'function' ? slot().map(extractText).join('') : ''
    }
  }
  return ''
}

function alignOf(cell: VNode): ColumnAlign {
  const props = cell.props as { align?: unknown; style?: { textAlign?: unknown } } | null
  const raw = props?.style?.textAlign ?? props?.align
  if (raw === 'center' || raw === 'right' || raw === 'left') return raw
  return 'left'
}

function cellChildren(cell: VNode): VNodeChild {
  const raw = normalizeChildren(cell.children)
  return raw.length === 1 ? raw[0] : raw
}

function extractTableVNodes(root: VNodeChild[]): { columns: ExtractedColumn[]; rows: ExtractedRow[] } {
  const sections = flattenVNodes(root)
  const headRows: VNode[] = []
  const bodyRows: VNode[] = []
  for (const node of sections) {
    if (node.type === 'thead') headRows.push(...flattenVNodes(normalizeChildren(node.children)).filter(n => n.type === 'tr'))
    else if (node.type === 'tbody') bodyRows.push(...flattenVNodes(normalizeChildren(node.children)).filter(n => n.type === 'tr'))
    else if (node.type === 'tr') bodyRows.push(node)
  }

  let headerRow: VNode | undefined = headRows[0]
  if (!headerRow && bodyRows.length > 0) {
    const firstCells = flattenVNodes(normalizeChildren(bodyRows[0].children))
    if (firstCells.length > 0 && firstCells.every(c => c.type === 'th')) {
      headerRow = bodyRows.shift()
    }
  }

  const columns: ExtractedColumn[] = headerRow
    ? flattenVNodes(normalizeChildren(headerRow.children))
      .filter(n => n.type === 'th' || n.type === 'td')
      .map(cell => {
        const content = cellChildren(cell)
        return { label: extractText(content).trim(), header: content, align: alignOf(cell) }
      })
    : []

  const rows: ExtractedRow[] = bodyRows.map(tr => ({
    cells: flattenVNodes(normalizeChildren(tr.children))
      .filter(n => n.type === 'td' || n.type === 'th')
      .map(cellChildren)
  }))

  return { columns, rows }
}

export const ElementStyledTable = defineComponent({
  name: 'ElementStyledTable',
  setup(_, { slots }) {
    return () => h('div', { class: 'imd-el-table-wrap' }, [
      h('table', { class: 'imd-el-table' }, slots.default?.())
    ])
  }
})

export const ElementMarkdownTable = defineComponent({
  name: 'ElementMarkdownTable',
  setup(_, { slots }) {
    return () => {
      const slotNodes = slots.default?.() ?? []
      const { columns, rows } = extractTableVNodes(slotNodes)
      if (!columns.length) {
        return h('div', { class: 'imd-el-table-wrap' }, [
          h('table', { class: 'imd-el-table' }, slotNodes)
        ])
      }
      return h(ElTable, { data: rows, border: true, stripe: true, style: { width: '100%' } }, () =>
        columns.map((col, idx) => h(ElTableColumn, {
          key: col.label || idx,
          label: col.label,
          align: col.align
        }, {
          header: () => col.header,
          default: ({ $index }: { $index: number }) => rows[$index]?.cells[idx] ?? null
        })))
    }
  }
})
