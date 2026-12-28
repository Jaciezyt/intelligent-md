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
import type { ComponentNode, DocNode, Json, PendingPlaceholder } from '@intelligent-md/core'
import type { Binding, NodeInfo, Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { ComponentsProvider, LibraryStore, type UILibrary } from './components.ts'
import { formatMessage, type RendererMessages } from './messages.ts'
import { DefaultSkeleton, type SkeletonOption } from './skeleton.ts'

export { useComponents, type LocalComponentProps, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText, type MathFormulaProps } from './math.ts'
export { useInstanceContext, useStreaming } from './control.ts'
export type { RendererMessages } from './messages.ts'
export type { SkeletonOption, SkeletonProps } from './skeleton.ts'

export type RenderText = (value: string) => ReactNode
export type RenderMath = (node: ReactNode, info: { tex: string; display: boolean }) => ReactNode

export type IntelligentMarkdownProps = {
  session: Session
  ui?: UILibrary
  messages?: RendererMessages
  skeleton?: SkeletonOption
  renderText?: RenderText
  renderMath?: RenderMath
}

type InlineRenderers = {
  renderText?: RenderText
  renderMath?: RenderMath
}

type RenderContext = {
  session: Session
  frame: Snapshot
  renderText?: RenderText
  renderMath?: RenderMath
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

function renderBlock(ctx: RenderContext, node: DocNode, path: string): ReactNode {
  const children = () => 'children' in node ? blocks(ctx, node.children, path) : []
  switch (node.type) {
    case 'heading': return h('h' + node.depth, { key: path }, children())
    case 'paragraph': return h('p', { key: path }, children())
    case 'list': return node.ordered
      ? h('ol', { key: path, ...(node.start !== undefined ? { start: node.start } : {}) }, children())
      : h('ul', { key: path }, children())
    case 'listItem': return h('li', { key: path }, children())
    case 'blockquote': return h('blockquote', { key: path }, children())
    case 'link': return h('a', { key: path, href: node.url }, children())
    case 'thematicBreak': return h('hr', { key: path })
    case 'math': return renderMathNode(node.value, true, path, ctx.renderMath)
    case 'code': return h('pre', { key: path }, h('code', null, renderTextNode(node.value, ctx.renderText)))
    case 'strong': return h('strong', { key: path }, children())
    case 'emphasis': return h('em', { key: path }, children())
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

export function IntelligentMarkdown({ session, ui, messages, skeleton, renderText, renderMath }: IntelligentMarkdownProps) {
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
      blocks({ session, frame, renderText, renderMath, messages, skeleton }, frame.tree.children, 'root')
    )
  )
}
