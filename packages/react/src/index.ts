import {
  createElement as h,
  Fragment,
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type ElementType,
  type ReactNode
} from 'react'
import type { ComponentNode, DocNode, ImageNode, Json, PendingPlaceholder, TableNode } from '@intelligent-md/core'
import type { Binding, MarkdownRoutes, NodeInfo, Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { ComponentsProvider, LibraryStore, type UILibrary } from './components.ts'
import {
  cellDataOf,
  codeDataOf,
  imageDataOf,
  lookupReactMarkdownRoute,
  renderRoutedReactElement,
  tableDataOf
} from './markdown-elements.ts'
import { formatMessage, type RendererMessages } from './messages.ts'
import { DefaultSkeleton, type SkeletonOption } from './skeleton.ts'

export { useComponents, type LocalComponentProps, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText, type MathFormulaProps } from './math.ts'
export { useInstanceContext, useStreaming } from './control.ts'
export type { RendererMessages } from './messages.ts'
export type { SkeletonOption, SkeletonProps } from './skeleton.ts'

export type RenderText = (value: string) => ReactNode
export type RenderMath = (node: ReactNode, info: { tex: string; display: boolean }) => ReactNode
export type RenderImage = (info: { url: string; alt: string; title?: string; width?: number; height?: number }) => ReactNode

export type IntelligentMarkdownProps = {
  session: Session
  ui?: UILibrary
  markdown?: MarkdownRoutes
  messages?: RendererMessages
  skeleton?: SkeletonOption
  renderText?: RenderText
  renderMath?: RenderMath
  renderImage?: RenderImage
}

type InlineRenderers = {
  renderText?: RenderText
  renderMath?: RenderMath
}

type RenderContext = {
  session: Session
  frame: Snapshot
  markdown?: MarkdownRoutes
  renderText?: RenderText
  renderMath?: RenderMath
  renderImage?: RenderImage
  messages?: RendererMessages
  skeleton?: SkeletonOption
}

const emptyProps: Readonly<Record<string, Json>> = Object.freeze({})

function nodeText(node: DocNode): string {
  if ('value' in node) return node.value
  if ('children' in node) return text(node.children)
  return ' '
}

function text(nodes: DocNode[]): string {
  return nodes.map(nodeText).join('')
}

function renderTextNode(value: string, renderText?: RenderText): ReactNode {
  return renderText ? renderText(value) : value
}

function renderMathNode(tex: string, display: boolean, key: string, renderMath?: RenderMath): ReactNode {
  if (!renderMath) return h(MathFormula, { key, tex, display })
  return h(Fragment, { key }, renderMath(h(MathFormula, { tex, display }), { tex, display }))
}

// Inline control labels never mount links, nested controls, or host text/math renderers.
function inline(node: DocNode, key: string, renderers?: InlineRenderers): ReactNode {
  switch (node.type) {
    case 'text': return renderers?.renderText ? h(Fragment, { key }, renderers.renderText(node.value)) : node.value
    case 'inlineCode': return h('code', { key }, renderTextNode(node.value, renderers?.renderText))
    case 'inlineMath': return renderMathNode(node.value, false, key, renderers?.renderMath)
    case 'break': return h('br', { key })
    case 'strong': return h('strong', { key }, node.children.map((child, i) => inline(child, key + '.' + i)))
    case 'emphasis': return h('em', { key }, node.children.map((child, i) => inline(child, key + '.' + i)))
    case 'delete': return h('del', { key }, node.children.map((child, i) => inline(child, key + '.' + i)))
    case 'kbd': return h('kbd', { key }, node.value)
    case 'mark': return h('mark', { key }, node.children.map((child, i) => inline(child, key + '.' + i)))
    default: return text([node])
  }
}

function resolveUnavailableLabel(
  binding: Binding,
  info: NodeInfo | undefined,
  content: string,
  messages?: RendererMessages
): string {
  let custom = ''
  if (typeof binding.fallback === 'function') {
    try {
      const result = binding.fallback(info?.props ?? emptyProps, content)
      if (typeof result === 'string') custom = result
    } catch { /* Fall back to default placeholder. */ }
  }
  const fallback = custom || content || (typeof binding.fallback === 'string' ? binding.fallback : '')
  if (fallback) return fallback
  const prop = binding.contract.model?.prop
  const value = prop ? info?.props[prop] : undefined
  return value != null
    ? String(value)
    : formatMessage(messages?.componentUnavailable, binding.contract.name, binding.contract.name + ' is unavailable')
}

function renderComponentNode(ctx: RenderContext, node: ComponentNode, path: string): ReactNode {
  const { session, frame, messages } = ctx
  const info = frame.nodes[path]
  const binding = session.binding(node.name)
  const children = () => blocks(ctx, node.children, path)
  if (!info?.available || info.version !== binding.version) {
    if (binding.contract.layout) return h(Fragment, { key: path }, children())
    return h('span', { key: path, 'aria-disabled': 'true' }, resolveUnavailableLabel(binding, info, text(node.children), messages))
  }
  if (binding.builtinLayout) return renderLayout(binding.builtinLayout, info, children())
  const { content } = binding.contract
  if (content === 'none') {
    return h(Control, { key: info.key, session, info, binding, messages })
  }
  let slotChildren: ReactNode
  if (content === 'blocks') {
    slotChildren = children()
  } else {
    const [first] = node.children
    slotChildren = first?.type === 'paragraph' && node.children.length === 1
      ? first.children.map((child, i) => inline(child, path + '.inline[' + i + ']'))
      : text(node.children)
  }
  return h(Control, { key: info.key, session, info, binding, messages }, slotChildren)
}

function renderTable(ctx: RenderContext, node: TableNode, path: string): ReactNode {
  const [head, ...body] = node.children
  const align = node.align ?? []
  const trRoute = lookupReactMarkdownRoute('tr', ctx.session, ctx.markdown)
  const thRoute = lookupReactMarkdownRoute('th', ctx.session, ctx.markdown)
  const tdRoute = lookupReactMarkdownRoute('td', ctx.session, ctx.markdown)
  const theadRoute = lookupReactMarkdownRoute('thead', ctx.session, ctx.markdown)
  const tbodyRoute = lookupReactMarkdownRoute('tbody', ctx.session, ctx.markdown)
  const renderRow = (row: TableNode['children'][number], rowIndex: number, tag: 'th' | 'td') => {
    const rowPath = `${path}.children[${rowIndex}]`
    const cellRoute = tag === 'th' ? thRoute : tdRoute
    const cells = row.children.map((cell, colIndex) => {
      const cellPath = `${rowPath}.children[${colIndex}]`
      const cellAlign = align[colIndex]
      const kids = blocks(ctx, cell.children, cellPath)
      const routedCell = renderRoutedReactElement(cellRoute, tag, cellDataOf(cellAlign), cellPath, kids)
      if (routedCell) return routedCell
      const style = cellAlign ? { textAlign: cellAlign } : undefined
      return h(tag, { key: cellPath, ...(style ? { style } : {}) }, kids)
    })
    return renderRoutedReactElement(trRoute, 'tr', {}, rowPath, cells) ?? h('tr', { key: rowPath }, cells)
  }
  const headRows = head ? [renderRow(head, 0, 'th')] : []
  const bodyRows = body.map((row, i) => renderRow(row, i + 1, 'td'))
  const sections = [
    ...(head ? [renderRoutedReactElement(theadRoute, 'thead', {}, 'thead', headRows) ?? h('thead', { key: 'thead' }, headRows)] : []),
    ...(body.length ? [renderRoutedReactElement(tbodyRoute, 'tbody', {}, 'tbody', bodyRows) ?? h('tbody', { key: 'tbody' }, bodyRows)] : [])
  ]
  const route = lookupReactMarkdownRoute('table', ctx.session, ctx.markdown)
  const routed = renderRoutedReactElement(route, 'table', tableDataOf(node), path, sections)
  return routed ?? h('table', { key: path }, sections)
}

const simpleBlockTag: Record<string, string> = {
  paragraph: 'p',
  strong: 'strong',
  emphasis: 'em',
  delete: 'del'
}

function isTaskList(node: Extract<DocNode, { type: 'list' }>): boolean {
  return !node.ordered && node.children.some(child => child.type === 'listItem' && typeof child.checked === 'boolean')
}

function renderListItem(ctx: RenderContext, node: Extract<DocNode, { type: 'listItem' }>, path: string): ReactNode {
  if (typeof node.checked !== 'boolean') return h('li', { key: path }, blocks(ctx, node.children, path))
  const route = lookupReactMarkdownRoute('checkbox', ctx.session, ctx.markdown)
  const checkbox = renderRoutedReactElement(route, 'checkbox', { checked: node.checked, disabled: true }, 'check')
    ?? h('input', { key: 'check', type: 'checkbox', checked: node.checked, disabled: true, readOnly: true })
  const [first, ...rest] = node.children
  if (first?.type === 'paragraph') {
    const firstPath = path + '.children[0]'
    const p = h('p', { key: firstPath }, [checkbox, ' ', ...blocks(ctx, first.children, firstPath)])
    const tail = rest.map((child, i) => renderBlock(ctx, child, path + '.children[' + (i + 1) + ']'))
    return h('li', { key: path, 'data-task-list-item': '', style: { listStyle: 'none' } }, [p, ...tail])
  }
  return h('li', { key: path, 'data-task-list-item': '', style: { listStyle: 'none' } }, [checkbox, ' ', ...blocks(ctx, node.children, path)])
}

function renderImageNode(ctx: RenderContext, node: ImageNode, path: string): ReactNode {
  const info = {
    url: node.url,
    alt: node.alt,
    ...(node.title ? { title: node.title } : {}),
    ...(node.width !== undefined ? { width: node.width } : {}),
    ...(node.height !== undefined ? { height: node.height } : {})
  }
  if (ctx.renderImage) return h(Fragment, { key: path }, ctx.renderImage(info))
  const route = lookupReactMarkdownRoute('img', ctx.session, ctx.markdown)
  const routed = renderRoutedReactElement(route, 'img', imageDataOf(node), path)
  if (routed) return routed
  return h('img', { key: path, ...imageDataOf(node) })
}

function renderRoutableBlock(ctx: RenderContext, node: DocNode, path: string, children: () => ReactNode[]): ReactNode | undefined {
  if (node.type === 'blockquote') {
    const kids = children()
    const route = lookupReactMarkdownRoute('blockquote', ctx.session, ctx.markdown)
    return renderRoutedReactElement(route, 'blockquote', {}, path, kids) ?? h('blockquote', { key: path }, kids)
  }
  if (node.type === 'callout') {
    const kids = children()
    const titleContent = node.titleNodes?.length
      ? blocks(ctx, node.titleNodes, path + '.title')
      : node.title
    const data: Record<string, unknown> = {
      kind: node.kind,
      dialect: node.dialect,
      ...(node.title ? { title: node.title } : {}),
      ...(titleContent !== undefined ? { titleContent } : {}),
      ...(node.foldable ? { foldable: node.foldable } : {})
    }
    const route = lookupReactMarkdownRoute('callout', ctx.session, ctx.markdown)
    const routed = renderRoutedReactElement(route, 'callout', data, path, kids)
    if (routed) return routed
    if (node.foldable) {
      return h('details', { key: path, 'data-callout': node.kind, open: node.foldable !== 'collapsed' },
        h('summary', null, titleContent ?? node.kind),
        ...kids)
    }
    return h('aside', { key: path, 'data-callout': node.kind },
      h('p', null, h('strong', null, titleContent ?? node.kind)),
      ...kids)
  }
  if (node.type === 'kbd') {
    const route = lookupReactMarkdownRoute('kbd', ctx.session, ctx.markdown)
    return renderRoutedReactElement(route, 'kbd', { value: node.value }, path, node.value)
      ?? h('kbd', { key: path }, node.value)
  }
  if (node.type === 'mark') {
    const kids = children()
    const route = lookupReactMarkdownRoute('mark', ctx.session, ctx.markdown)
    return renderRoutedReactElement(route, 'mark', {}, path, kids)
      ?? h('mark', { key: path }, kids)
  }
  if (node.type === 'link') {
    const kids = children()
    const route = lookupReactMarkdownRoute('a', ctx.session, ctx.markdown)
    return renderRoutedReactElement(route, 'a', { href: node.url }, path, kids) ?? h('a', { key: path, href: node.url }, kids)
  }
  if (node.type === 'thematicBreak') {
    const route = lookupReactMarkdownRoute('hr', ctx.session, ctx.markdown)
    return renderRoutedReactElement(route, 'hr', {}, path) ?? h('hr', { key: path })
  }
  if (node.type === 'code') {
    const route = lookupReactMarkdownRoute('code', ctx.session, ctx.markdown)
    const content = renderTextNode(node.value, ctx.renderText)
    return renderRoutedReactElement(route, 'code', codeDataOf(node), path, content)
      ?? h('pre', { key: path }, h('code', null, content))
  }
  return undefined
}

function renderBlock(ctx: RenderContext, node: DocNode, path: string): ReactNode {
  const children = () => 'children' in node ? blocks(ctx, node.children, path) : []
  if (Object.hasOwn(simpleBlockTag, node.type)) return h(simpleBlockTag[node.type], { key: path }, children())
  const routable = renderRoutableBlock(ctx, node, path, children)
  if (routable !== undefined) return routable
  switch (node.type) {
    case 'heading': return h('h' + node.depth, { key: path }, children())
    case 'list': return node.ordered
      ? h('ol', { key: path, ...(node.start !== undefined ? { start: node.start } : {}) }, children())
      : h('ul', { key: path, ...(isTaskList(node) ? { 'data-task-list': '' } : {}) }, children())
    case 'listItem': return renderListItem(ctx, node, path)
    case 'image': return renderImageNode(ctx, node, path)
    case 'table': return renderTable(ctx, node, path)
    case 'math': return renderMathNode(node.value, true, path, ctx.renderMath)
    case 'component': return renderComponentNode(ctx, node, path)
    default: return inline(node, path, ctx)
  }
}

function isReactComponent(value: unknown): value is ElementType {
  return typeof value === 'function' || (typeof value === 'object' && value !== null && '$$typeof' in value)
}

function renderPending(ctx: RenderContext, item: PendingPlaceholder): ReactNode {
  const binding = ctx.session.binding(item.name)
  if (binding.component === null || binding.skeleton === false) return null
  const key = 'pending:' + item.range.start + ':' + item.name
  const wrap = (child: ReactNode) => h('div', {
    key,
    'data-imd-component': item.name,
    'data-imd-pending': '',
    'aria-busy': 'true'
  }, child)
  if (isReactComponent(binding.skeleton)) {
    return wrap(h(binding.skeleton as ComponentType<Record<string, Json>>, item.props))
  }
  if (binding.skeleton === true || (ctx.skeleton && !binding.contract.layout)) {
    const view = isReactComponent(ctx.skeleton) ? ctx.skeleton : DefaultSkeleton
    return wrap(h(view, { name: item.name, props: item.props, messages: ctx.messages }))
  }
  return null
}

function blocks(ctx: RenderContext, nodes: DocNode[], parent: string): ReactNode[] {
  const pending = ctx.frame.placeholders.filter(item => item.parent === parent)
  if (!pending.length) return nodes.map((node, index) => renderBlock(ctx, node, parent + '.children[' + index + ']'))
  const out: ReactNode[] = []
  for (let index = 0; index <= nodes.length; index++) {
    for (const item of pending) {
      if (item.index === index) {
        const placeholder = renderPending(ctx, item)
        if (placeholder) out.push(placeholder)
      }
    }
    if (index < nodes.length) out.push(renderBlock(ctx, nodes[index], parent + '.children[' + index + ']'))
  }
  return out
}

export function IntelligentMarkdown({ session, ui, markdown, messages, skeleton, renderText, renderMath, renderImage }: IntelligentMarkdownProps) {
  const subscribe = useCallback((listener: () => void) => session.subscribe(() => listener()), [session])
  const getSnapshot = useCallback(() => session.getSnapshot(), [session])
  const frame = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const storeRef = useRef<LibraryStore | null>(null)
  if (!storeRef.current) storeRef.current = new LibraryStore(session, ui)
  const store = storeRef.current
  store.setHost(session, ui)

  useLayoutEffect(() => {
    store.notify()
  }, [store, session, ui, frame])

  return h(
    ComponentsProvider,
    { store },
    h(
      'article',
      { className: 'intelligent-markdown' },
      blocks({ session, frame, markdown, renderText, renderMath, renderImage, messages, skeleton }, frame.tree.children, 'root')
    )
  )
}
