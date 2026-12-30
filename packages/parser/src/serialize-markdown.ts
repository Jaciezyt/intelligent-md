import type { DocNode, TableAlign, TableNode } from '@intelligent-md/core'

export type MarkdownSerializeContext = {
  format: 'mdx' | 'mdc'
  inTableCell?: boolean
  serializeComponent(node: Extract<DocNode, { type: 'component' }>): string | undefined
}

function escapeText(value: string, ctx: MarkdownSerializeContext): string {
  let out = value.replace(/\$/g, '\\$')
  if (ctx.format === 'mdx') {
    out = out.replace(/([{<>}])/g, (ch, _m, offset: number) => {
      if (ch === '>' && offset > 0 && out[offset - 1] !== '\n') return ch
      return '\\' + ch
    })
  } else {
    out = out.replace(/\{\{/g, '\\{\\{')
  }
  if (ctx.inTableCell) out = out.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br />')
  return out
}

function serializeInlineCode(value: string): string {
  let longest = 0
  for (const run of value.matchAll(/`+/g)) {
    if (run[0].length > longest) longest = run[0].length
  }
  const fence = '`'.repeat(longest + 1)
  const pad = value.startsWith('`') || value.endsWith('`') || (value.startsWith(' ') && value.endsWith(' ') && value.trim().length > 0)
  return pad ? `${fence} ${value} ${fence}` : `${fence}${value}${fence}`
}

function formatDestination(url: string): string {
  return /[\s()<>]/.test(url) ? `<${url}>` : url
}

function formatTitle(title: string): string {
  return `"${title.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function serializeInlineNodes(nodes: readonly DocNode[], ctx: MarkdownSerializeContext): string {
  return nodes.map(node => serializeInline(node, ctx)).join('')
}

function serializeImage(node: Extract<DocNode, { type: 'image' }>, ctx: MarkdownSerializeContext): string {
  const hasSize = node.width !== undefined || node.height !== undefined
  if (hasSize && ctx.format === 'mdx') {
    const attrs = [
      `src=${JSON.stringify(node.url)}`,
      `alt=${JSON.stringify(node.alt)}`,
      ...(node.title ? [`title=${JSON.stringify(node.title)}`] : []),
      ...(node.width !== undefined ? [`width={${node.width}}`] : []),
      ...(node.height !== undefined ? [`height={${node.height}}`] : [])
    ]
    return `<img ${attrs.join(' ')} />`
  }
  const alt = node.alt.replace(/([[\]\\])/g, '\\$1')
  const title = node.title ? ' ' + formatTitle(node.title) : ''
  const base = `![${alt}](${formatDestination(node.url)}${title})`
  if (!hasSize) return base
  const mdcAttrs = [
    ...(node.width !== undefined ? [`width="${node.width}"`] : []),
    ...(node.height !== undefined ? [`height="${node.height}"`] : [])
  ]
  return `${base}{${mdcAttrs.join(' ')}}`
}

function serializeInline(node: DocNode, ctx: MarkdownSerializeContext): string {
  switch (node.type) {
    case 'text': return escapeText(node.value, ctx)
    case 'inlineCode': return serializeInlineCode(node.value)
    case 'inlineMath': return `$${node.value}$`
    case 'strong': return `**${serializeInlineNodes(node.children, ctx)}**`
    case 'emphasis': return `*${serializeInlineNodes(node.children, ctx)}*`
    case 'delete': return `~~${serializeInlineNodes(node.children, ctx)}~~`
    case 'kbd': return `<kbd>${node.value}</kbd>`
    case 'mark': return `<mark>${serializeInlineNodes(node.children, ctx)}</mark>`
    case 'break': return '  \n'
    case 'link': return `[${serializeInlineNodes(node.children, ctx)}](${formatDestination(node.url)})`
    case 'image': return serializeImage(node, ctx)
    default: return serializeBlock(node, ctx) ?? ''
  }
}

function serializeCodeBlock(value: string, lang?: string, meta?: string): string {
  let longest = 2
  for (const run of value.matchAll(/`{3,}/g)) {
    if (run[0].length > longest) longest = run[0].length
  }
  const fence = '`'.repeat(longest + 1)
  const info = lang && meta ? `${lang} ${meta}` : (lang ?? '')
  return `${fence}${info}\n${value}\n${fence}`
}

function alignDelimiter(align: TableAlign | undefined): string {
  if (align === 'left') return ':---'
  if (align === 'center') return ':---:'
  if (align === 'right') return '---:'
  return '---'
}

function serializeTable(node: TableNode, ctx: MarkdownSerializeContext): string {
  if (!node.children.length) return ''
  const cellCtx: MarkdownSerializeContext = { ...ctx, inTableCell: true }
  const rows = node.children.map(row => row.children.map(cell => serializeInlineNodes(cell.children, cellCtx).trim()))
  const cols = Math.max(...rows.map(r => r.length), 1)
  const formatRow = (cells: string[]) => '| ' + Array.from({ length: cols }, (_, i) => cells[i] ?? '').join(' | ') + ' |'
  const sep = '| ' + Array.from({ length: cols }, (_, i) => alignDelimiter(node.align?.[i])).join(' | ') + ' |'
  const [head, ...body] = rows
  return [formatRow(head), sep, ...body.map(formatRow)].join('\n')
}

function indentContinuation(text: string, prefix: string): string {
  return text.split('\n').map((line, i) => {
    if (i === 0) return line
    return line ? prefix + line : ''
  }).join('\n')
}

function taskCheckbox(checked: boolean | undefined): string {
  if (checked === true) return '[x] '
  if (checked === false) return '[ ] '
  return ''
}

function serializeList(node: Extract<DocNode, { type: 'list' }>, ctx: MarkdownSerializeContext): string {
  const start = node.start ?? 1
  const items = node.children.map((item, idx) => {
    if (item.type !== 'listItem') return serializeBlock(item, ctx) ?? ''
    const marker = node.ordered ? `${start + idx}. ` : '- '
    const body = serializeBlocks(item.children, ctx)
    const pad = ' '.repeat(marker.length)
    return marker + taskCheckbox(item.checked) + indentContinuation(body, pad)
  })
  const loose = node.children.some(item => item.type === 'listItem' && item.children.length > 1)
  return items.join(loose ? '\n\n' : '\n')
}

export function serializeBlock(node: DocNode, ctx: MarkdownSerializeContext): string | undefined {
  switch (node.type) {
    case 'heading': return `${'#'.repeat(node.depth)} ${serializeInlineNodes(node.children, ctx)}`
    case 'paragraph': return serializeInlineNodes(node.children, ctx)
    case 'blockquote': {
      const inner = serializeBlocks(node.children, ctx)
      return inner.split('\n').map(line => (line ? `> ${line}` : '>')).join('\n')
    }
    case 'callout': {
      const fold = node.foldable === 'expanded' ? '+' : node.foldable === 'collapsed' ? '-' : ''
      const title = node.titleNodes?.length
        ? serializeInlineNodes(node.titleNodes, ctx)
        : (node.title ?? '')
      const header = `> [!${node.kind.toUpperCase()}]${fold}${title ? ' ' + title : ''}`
      const inner = serializeBlocks(node.children, ctx)
      if (!inner) return header
      return [header, ...inner.split('\n').map(line => (line ? `> ${line}` : '>'))].join('\n')
    }
    case 'list': return serializeList(node, ctx)
    case 'table': return serializeTable(node, ctx)
    case 'thematicBreak': return '---'
    case 'math': return `$$\n${node.value}\n$$`
    case 'code': return serializeCodeBlock(node.value, node.lang, node.meta)
    case 'component': return ctx.serializeComponent(node)
    case 'text': return escapeText(node.value, ctx)
    default: return serializeInline(node, ctx)
  }
}

export function serializeBlocks(nodes: readonly DocNode[], ctx: MarkdownSerializeContext): string {
  const parts: string[] = []
  for (const node of nodes) {
    const out = serializeBlock(node, ctx)
    if (out !== undefined && out !== '') parts.push(out)
  }
  return parts.join('\n\n')
}
