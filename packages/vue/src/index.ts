import { defineComponent, h, shallowRef, watch, type Component, type PropType, type Slot, type SlotsType, type VNodeChild } from 'vue'
import type { ComponentNode, DocNode, ImageNode, Json, PendingPlaceholder, TableNode } from '@intelligent-md/core'
import type { Binding, MarkdownRoutes, NodeInfo, Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { provideComponents, type UILibrary } from './components.ts'
import {
  cellDataOf,
  codeDataOf,
  imageDataOf,
  lookupVueMarkdownRoute,
  renderRoutedVueElement,
  tableDataOf
} from './markdown-elements.ts'
import { formatMessage, type RendererMessages } from './messages.ts'
import { DefaultSkeleton, type SkeletonOption } from './skeleton.ts'
export { useComponents, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText } from './math.ts'
export { useInstanceContext, useStreaming } from './control.ts'
export type { RendererMessages } from './messages.ts'
export type { SkeletonOption } from './skeleton.ts'

type TextSlot = Slot<{ value: string }>
type MathSlot = Slot<{ tex: string; display: boolean; node: VNodeChild }>
type ImageSlot = Slot<{ url: string; alt: string; title?: string; width?: number; height?: number }>
type InlineSlots = { text?: TextSlot; math?: MathSlot }
type RenderContext = {
  session: Session
  frame: Snapshot
  markdown?: MarkdownRoutes
  text?: TextSlot
  math?: MathSlot
  image?: ImageSlot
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

function renderText(value: string, slot?: TextSlot) {
  return slot?.({ value }) ?? value
}

function renderMath(tex: string, display: boolean, slot?: MathSlot): VNodeChild {
  const node = h(MathFormula, { tex, display })
  return slot?.({ tex, display, node }) ?? node
}

// Inline control labels never mount links, nested controls, or host text/math slots.
function inline(node: DocNode, slots?: InlineSlots): VNodeChild {
  switch (node.type) {
    case 'text': return renderText(node.value, slots?.text)
    case 'inlineCode': return h('code', renderText(node.value, slots?.text))
    case 'inlineMath': return renderMath(node.value, false, slots?.math)
    case 'break': return h('br')
    case 'strong': return h('strong', node.children.map(child => inline(child)))
    case 'emphasis': return h('em', node.children.map(child => inline(child)))
    case 'delete': return h('del', node.children.map(child => inline(child)))
    case 'kbd': return h('kbd', node.value)
    case 'mark': return h('mark', node.children.map(child => inline(child)))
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

function renderComponentNode(ctx: RenderContext, node: ComponentNode, path: string): VNodeChild {
  const { session, frame, messages } = ctx
  const info = frame.nodes[path]
  const binding = session.binding(node.name)
  const children = () => blocks(ctx, node.children, path)
  if (!info?.available || info.version !== binding.version) {
    if (binding.contract.layout) return children()
    return h('span', { 'aria-disabled': 'true' }, resolveUnavailableLabel(binding, info, text(node.children), messages))
  }
  if (binding.builtinLayout) return renderLayout(binding.builtinLayout, info, children())
  const { content } = binding.contract
  const slot = () => {
    if (content === 'blocks') return children()
    const [first] = node.children
    return first?.type === 'paragraph' && node.children.length === 1
      ? first.children.map(child => inline(child)) : text(node.children)
  }
  return h(Control, { key: info.key, session, info, binding, messages }, content === 'none' ? {} : { default: slot })
}

function renderTable(ctx: RenderContext, node: TableNode, path: string): VNodeChild {
  const [head, ...body] = node.children
  const align = node.align ?? []
  const trRoute = lookupVueMarkdownRoute('tr', ctx.session, ctx.markdown)
  const thRoute = lookupVueMarkdownRoute('th', ctx.session, ctx.markdown)
  const tdRoute = lookupVueMarkdownRoute('td', ctx.session, ctx.markdown)
  const theadRoute = lookupVueMarkdownRoute('thead', ctx.session, ctx.markdown)
  const tbodyRoute = lookupVueMarkdownRoute('tbody', ctx.session, ctx.markdown)
  const renderRow = (row: TableNode['children'][number], rowIndex: number, tag: 'th' | 'td') => {
    const rowPath = `${path}.children[${rowIndex}]`
    const cellRoute = tag === 'th' ? thRoute : tdRoute
    const cells = () => row.children.map((cell, colIndex) => {
      const cellAlign = align[colIndex]
      const kids = () => blocks(ctx, cell.children, `${rowPath}.children[${colIndex}]`)
      const routedCell = renderRoutedVueElement(cellRoute, tag, cellDataOf(cellAlign), kids)
      if (routedCell !== undefined) return routedCell
      const style = cellAlign ? { textAlign: cellAlign } : undefined
      return h(tag, style ? { style } : null, kids())
    })
    return renderRoutedVueElement(trRoute, 'tr', {}, cells) ?? h('tr', cells())
  }
  const sections = () => [
    ...(head ? [renderRoutedVueElement(theadRoute, 'thead', {}, () => [renderRow(head, 0, 'th')]) ?? h('thead', [renderRow(head, 0, 'th')])] : []),
    ...(body.length
      ? [renderRoutedVueElement(tbodyRoute, 'tbody', {}, () => body.map((row, i) => renderRow(row, i + 1, 'td')))
        ?? h('tbody', body.map((row, i) => renderRow(row, i + 1, 'td')))]
      : [])
  ]
  const route = lookupVueMarkdownRoute('table', ctx.session, ctx.markdown)
  return renderRoutedVueElement(route, 'table', tableDataOf(node), sections) ?? h('table', sections())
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

function renderListItem(ctx: RenderContext, node: Extract<DocNode, { type: 'listItem' }>, path: string): VNodeChild {
  if (typeof node.checked !== 'boolean') return h('li', blocks(ctx, node.children, path))
  const route = lookupVueMarkdownRoute('checkbox', ctx.session, ctx.markdown)
  const checkbox = renderRoutedVueElement(route, 'checkbox', { checked: node.checked, disabled: true })
    ?? h('input', { type: 'checkbox', checked: node.checked, disabled: true })
  const [first, ...rest] = node.children
  if (first?.type === 'paragraph') {
    const firstPath = path + '.children[0]'
    const p = h('p', [checkbox, ' ', ...blocks(ctx, first.children, firstPath)])
    const tail = rest.map((child, i) => renderBlock(ctx, child, path + '.children[' + (i + 1) + ']'))
    return h('li', { 'data-task-list-item': '', style: { listStyle: 'none' } }, [p, ...tail])
  }
  return h('li', { 'data-task-list-item': '', style: { listStyle: 'none' } }, [checkbox, ' ', ...blocks(ctx, node.children, path)])
}

function renderImageNode(ctx: RenderContext, node: ImageNode): VNodeChild {
  const info = {
    url: node.url,
    alt: node.alt,
    ...(node.title ? { title: node.title } : {}),
    ...(node.width !== undefined ? { width: node.width } : {}),
    ...(node.height !== undefined ? { height: node.height } : {})
  }
  if (ctx.image) return ctx.image(info)
  const route = lookupVueMarkdownRoute('img', ctx.session, ctx.markdown)
  return renderRoutedVueElement(route, 'img', imageDataOf(node)) ?? h('img', imageDataOf(node))
}

function renderRoutableBlock(ctx: RenderContext, node: DocNode, children: () => VNodeChild[]): VNodeChild | undefined {
  if (node.type === 'blockquote') {
    const route = lookupVueMarkdownRoute('blockquote', ctx.session, ctx.markdown)
    return renderRoutedVueElement(route, 'blockquote', {}, children) ?? h('blockquote', children())
  }
  if (node.type === 'callout') {
    const titleContent = node.titleNodes?.length
      ? blocks(ctx, node.titleNodes, 'callout-title')
      : node.title
    const data: Record<string, unknown> = {
      kind: node.kind,
      dialect: node.dialect,
      ...(node.title ? { title: node.title } : {}),
      ...(titleContent !== undefined ? { titleContent } : {}),
      ...(node.foldable ? { foldable: node.foldable } : {})
    }
    const route = lookupVueMarkdownRoute('callout', ctx.session, ctx.markdown)
    const routed = renderRoutedVueElement(route, 'callout', data, children)
    if (routed) return routed
    if (node.foldable) {
      return h('details', { 'data-callout': node.kind, open: node.foldable !== 'collapsed' }, [
        h('summary', titleContent ?? node.kind),
        ...children()
      ])
    }
    return h('aside', { 'data-callout': node.kind }, [
      h('p', [h('strong', titleContent ?? node.kind)]),
      ...children()
    ])
  }
  if (node.type === 'kbd') {
    const route = lookupVueMarkdownRoute('kbd', ctx.session, ctx.markdown)
    return renderRoutedVueElement(route, 'kbd', { value: node.value }, () => [node.value]) ?? h('kbd', node.value)
  }
  if (node.type === 'mark') {
    const route = lookupVueMarkdownRoute('mark', ctx.session, ctx.markdown)
    return renderRoutedVueElement(route, 'mark', {}, children) ?? h('mark', children())
  }
  if (node.type === 'link') {
    const route = lookupVueMarkdownRoute('a', ctx.session, ctx.markdown)
    return renderRoutedVueElement(route, 'a', { href: node.url }, children) ?? h('a', { href: node.url }, children())
  }
  if (node.type === 'thematicBreak') {
    const route = lookupVueMarkdownRoute('hr', ctx.session, ctx.markdown)
    return renderRoutedVueElement(route, 'hr', {}) ?? h('hr')
  }
  if (node.type === 'code') {
    const route = lookupVueMarkdownRoute('code', ctx.session, ctx.markdown)
    const content = () => [renderText(node.value, ctx.text)]
    return renderRoutedVueElement(route, 'code', codeDataOf(node), content) ?? h('pre', [h('code', renderText(node.value, ctx.text))])
  }
  return undefined
}

function renderBlock(ctx: RenderContext, node: DocNode, path: string): VNodeChild {
  const children = () => 'children' in node ? blocks(ctx, node.children, path) : []
  if (Object.hasOwn(simpleBlockTag, node.type)) return h(simpleBlockTag[node.type], children())
  const routable = renderRoutableBlock(ctx, node, children)
  if (routable !== undefined) return routable
  switch (node.type) {
    case 'heading': return h('h' + node.depth, children())
    case 'list': return node.ordered
      ? h('ol', { start: node.start }, children())
      : h('ul', isTaskList(node) ? { 'data-task-list': '' } : null, children())
    case 'listItem': return renderListItem(ctx, node, path)
    case 'image': return renderImageNode(ctx, node)
    case 'table': return renderTable(ctx, node, path)
    case 'math': return renderMath(node.value, true, ctx.math)
    case 'component': return renderComponentNode(ctx, node, path)
    default: return inline(node, ctx)
  }
}

function isComponent(value: unknown): value is Component {
  return typeof value === 'function' || (typeof value === 'object' && value !== null)
}

function renderPending(ctx: RenderContext, item: PendingPlaceholder): VNodeChild {
  const binding = ctx.session.binding(item.name)
  if (binding.component === null || binding.skeleton === false) return null
  const key = 'pending:' + item.range.start + ':' + item.name
  const wrap = (child: VNodeChild) => h('div', {
    key,
    'data-imd-component': item.name,
    'data-imd-pending': '',
    'aria-busy': 'true'
  }, [child])
  if (isComponent(binding.skeleton)) return wrap(h(binding.skeleton, item.props))
  if (binding.skeleton === true || (ctx.skeleton && !binding.contract.layout)) {
    const view = isComponent(ctx.skeleton) ? ctx.skeleton : DefaultSkeleton
    return wrap(h(view, { name: item.name, props: item.props, messages: ctx.messages }))
  }
  return null
}

function blocks(ctx: RenderContext, nodes: DocNode[], parent: string): VNodeChild[] {
  const pending = ctx.frame.placeholders.filter(item => item.parent === parent)
  if (!pending.length) return nodes.map((node, index) => renderBlock(ctx, node, parent + '.children[' + index + ']'))
  const out: VNodeChild[] = []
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

export const IntelligentMarkdown = defineComponent({
  name: 'IntelligentMarkdown',
  slots: Object as SlotsType<{ text?: TextSlot; math?: MathSlot; image?: ImageSlot }>,
  props: {
    session: { type: Object as PropType<Session>, required: true },
    ui: Object as PropType<UILibrary>,
    markdown: Object as PropType<MarkdownRoutes>,
    messages: Object as PropType<RendererMessages>,
    skeleton: { type: [Boolean, Object, Function] as PropType<SkeletonOption>, default: undefined }
  },
  setup(props, { slots }) {
    const frame = shallowRef<Snapshot>(props.session.getSnapshot())
    provideComponents(props, frame)
    watch(() => props.session, (session, _, cleanup) => {
      frame.value = session.getSnapshot()
      const update = (next: Snapshot) => {
        if (props.session === session && next.revision > frame.value.revision) frame.value = next
      }
      cleanup(session.subscribe(update))
      update(session.getSnapshot())
    }, { immediate: true, flush: 'sync' })
    return () => h('article', { class: 'intelligent-markdown' },
      blocks({
        session: props.session,
        frame: frame.value,
        markdown: props.markdown,
        text: slots.text,
        math: slots.math,
        image: slots.image,
        messages: props.messages,
        skeleton: props.skeleton
      }, frame.value.tree.children, 'root'))
  }
})
