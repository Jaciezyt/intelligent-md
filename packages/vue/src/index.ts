import { defineComponent, h, shallowRef, watch, type PropType, type VNodeChild } from 'vue'
import type { DocNode, Json } from '@intelligent-md/core'
import type { Session, Snapshot } from '@intelligent-md/runtime'
import { MathFormula } from './math.ts'
import { Control } from './control.ts'
import { renderLayout } from './layout.ts'
import { provideComponents, type UILibrary } from './components.ts'
export { useComponents, type UIComponent, type UILibrary } from './components.ts'
export { MathFormula, mathText } from './math.ts'
export { useInstanceContext } from './control.ts'

const emptyProps: Readonly<Record<string, Json>> = Object.freeze({})

function text(nodes: DocNode[]): string {
  return nodes.map(n => 'value' in n ? n.value : 'children' in n ? text(n.children) : ' ').join('')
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

function blocks(session: Session, frame: Snapshot, nodes: DocNode[], parent: string): VNodeChild[] {
  return nodes.map((node, index): VNodeChild => {
    const path = parent + '.children[' + index + ']'
    const children = () => 'children' in node ? blocks(session, frame, node.children, path) : []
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
      case 'strong': case 'emphasis': return h(node.type === 'strong' ? 'strong' : 'em', children())
      case 'component': {
        const info = frame.nodes[path]
        const binding = session.binding(node.name)
        if (!info?.available || info.version !== binding.version) {
          if (binding.contract.layout) return children()
          const content = text(node.children)
          const prop = binding.contract.model?.prop
          const value = prop && info?.props[prop]
          let custom = ''
          if (typeof binding.fallback === 'function') {
            try {
              const result = binding.fallback(info?.props ?? emptyProps, content)
              if (typeof result === 'string') custom = result
            } catch { /* Fall back to default placeholder. */ }
          }
          const fallback = custom || content || (typeof binding.fallback === 'string' ? binding.fallback : '')
          const label = fallback || (value != null ? String(value) : node.name + ' 暂不可用')
          return h('span', { 'aria-disabled': 'true' }, label)
        }
        if (binding.builtinLayout) return renderLayout(binding.builtinLayout, info, children())
        const { content } = binding.contract
        const slot = () => {
          if (content === 'blocks') return children()
          const [first] = node.children
          return first?.type === 'paragraph' && node.children.length === 1
            ? first.children.map(inline) : text(node.children)
        }
        return h(Control, { key: info.key, session, info, binding }, content === 'none' ? {} : { default: slot })
      }
      default: return inline(node)
    }
  })
}

export const IntelligentMarkdown = defineComponent({
  name: 'IntelligentMarkdown',
  props: {
    session: { type: Object as PropType<Session>, required: true },
    ui: Object as PropType<UILibrary>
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
      blocks(props.session, frame.value, frame.value.tree.children, 'root'))
  }
})
