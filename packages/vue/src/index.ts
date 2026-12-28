import { defineComponent, h, shallowRef, watch, type Component, type PropType, type Slot, type SlotsType, type VNodeChild } from 'vue'
import type { ComponentNode, DocNode, Json, PendingPlaceholder } from '@intelligent-md/core'
import type { Binding, NodeInfo, Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { provideComponents, type UILibrary } from './components.ts'
import { formatMessage, type RendererMessages } from './messages.ts'
import { DefaultSkeleton, type SkeletonOption } from './skeleton.ts'
export { useComponents, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText } from './math.ts'
export { useInstanceContext, useStreaming } from './control.ts'
export type { RendererMessages } from './messages.ts'
export type { SkeletonOption } from './skeleton.ts'

type TextSlot = Slot<{ value: string }>
type MathSlot = Slot<{ tex: string; display: boolean; node: VNodeChild }>
type InlineSlots = { text?: TextSlot; math?: MathSlot }
type RenderContext = { session: Session; frame: Snapshot; text?: TextSlot; math?: MathSlot; messages?: RendererMessages; skeleton?: SkeletonOption }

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

function renderBlock(ctx: RenderContext, node: DocNode, path: string): VNodeChild {
  const children = () => 'children' in node ? blocks(ctx, node.children, path) : []
  switch (node.type) {
    case 'heading': return h('h' + node.depth, children())
    case 'paragraph': return h('p', children())
    case 'list': return node.ordered ? h('ol', { start: node.start }, children()) : h('ul', children())
    case 'listItem': return h('li', children())
    case 'blockquote': return h('blockquote', children())
    case 'link': return h('a', { href: node.url }, children())
    case 'thematicBreak': return h('hr')
    case 'math': return renderMath(node.value, true, ctx.math)
    case 'code': return h('pre', [h('code', renderText(node.value, ctx.text))])
    case 'strong': return h('strong', children())
    case 'emphasis': return h('em', children())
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
  slots: Object as SlotsType<{ text?: TextSlot; math?: MathSlot }>,
  props: {
    session: { type: Object as PropType<Session>, required: true },
    ui: Object as PropType<UILibrary>,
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
        text: slots.text,
        math: slots.math,
        messages: props.messages,
        skeleton: props.skeleton
      }, frame.value.tree.children, 'root'))
  }
})
