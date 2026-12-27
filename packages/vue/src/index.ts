import { defineComponent, h, shallowRef, watch, type PropType, type VNodeChild } from 'vue'
import type { ComponentNode, DocNode, Json } from '@intelligent-md/core'
import type { Binding, NodeInfo, Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { provideComponents, type UILibrary } from './components.ts'
import { formatMessage, type RendererMessages } from './messages.ts'
export { useComponents, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText } from './math.ts'
export { useInstanceContext } from './control.ts'
export type { RendererMessages } from './messages.ts'

type RenderContext = { session: Session; frame: Snapshot; messages?: RendererMessages }

const emptyProps: Readonly<Record<string, Json>> = Object.freeze({})

function nodeText(node: DocNode): string {
  if ('value' in node) return node.value
  if ('children' in node) return text(node.children)
  return ' '
}

function text(nodes: DocNode[]): string {
  return nodes.map(nodeText).join('')
}

// Inline slots never mount links, nested controls, or block-level elements.
function inline(node: DocNode): VNodeChild {
  switch (node.type) {
    case 'text': return node.value
    case 'inlineCode': return h('code', node.value)
    case 'inlineMath': return h(MathFormula, { tex: node.value })
    case 'break': return h('br')
    case 'strong': return h('strong', node.children.map(inline))
    case 'emphasis': return h('em', node.children.map(inline))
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
      ? first.children.map(inline) : text(node.children)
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
    case 'math': return h(MathFormula, { tex: node.value, display: true })
    case 'code': return h('pre', [h('code', node.value)])
    case 'strong': return h('strong', children())
    case 'emphasis': return h('em', children())
    case 'component': return renderComponentNode(ctx, node, path)
    default: return inline(node)
  }
}

function blocks(ctx: RenderContext, nodes: DocNode[], parent: string): VNodeChild[] {
  return nodes.map((node, index) => renderBlock(ctx, node, parent + '.children[' + index + ']'))
}

export const IntelligentMarkdown = defineComponent({
  name: 'IntelligentMarkdown',
  props: {
    session: { type: Object as PropType<Session>, required: true },
    ui: Object as PropType<UILibrary>,
    messages: Object as PropType<RendererMessages>
  },
  setup(props) {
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
      blocks({ session: props.session, frame: frame.value, messages: props.messages }, frame.value.tree.children, 'root'))
  }
})
