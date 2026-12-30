import { defineComponent, h, type Component, type VNodeChild } from 'vue'
import type { DocNode, ImageNode, TableAlign, TableNode } from '@intelligent-md/core'
import {
  extractTableData,
  projectMarkdownProps,
  resolveMarkdownRoute,
  type MarkdownElement,
  type MarkdownRoutes,
  type ResolvedMarkdownRoute,
  type Session
} from '@intelligent-md/runtime'

export function lookupVueMarkdownRoute(
  element: MarkdownElement,
  session: Session,
  override?: MarkdownRoutes
): ResolvedMarkdownRoute | undefined {
  if (override && Object.hasOwn(override, element)) {
    return resolveMarkdownRoute(element, override, name => (
      session.contracts.some(c => c.name === name) ? session.binding(name) : undefined
    ))
  }
  return session.markdown(element)
}

export function renderRoutedVueElement(
  route: ResolvedMarkdownRoute | undefined,
  element: MarkdownElement,
  data: Record<string, unknown>,
  children?: () => VNodeChild[]
): VNodeChild | undefined {
  if (!route) return undefined
  const projected = projectMarkdownProps(route, element, data)
  if (!projected.ok) return undefined
  const view = projected.component as Component | string
  if (!projected.passChildren || !children) return h(view, projected.props)
  return typeof view === 'string'
    ? h(view, projected.props, children())
    : h(view, projected.props, { default: children })
}

export function imageDataOf(node: ImageNode): Record<string, unknown> {
  return {
    src: node.url,
    alt: node.alt,
    ...(node.title ? { title: node.title } : {}),
    ...(node.width !== undefined ? { width: node.width } : {}),
    ...(node.height !== undefined ? { height: node.height } : {})
  }
}

export function tableDataOf(node: TableNode): Record<string, unknown> {
  return extractTableData(node) as unknown as Record<string, unknown>
}

export function cellDataOf(align: TableAlign | undefined): Record<string, unknown> {
  return align ? { align, style: { textAlign: align } } : {}
}

export function codeDataOf(node: Extract<DocNode, { type: 'code' }>): Record<string, unknown> {
  return {
    code: node.value,
    ...(node.lang ? { lang: node.lang } : {}),
    ...(node.meta ? { meta: node.meta } : {})
  }
}

const proseNames: Record<Exclude<MarkdownElement, 'code' | 'callout' | 'kbd' | 'mark' | 'checkbox'>, [string, string]> = {
  hr: ['ProseHr', 'prose-hr'],
  img: ['ProseImg', 'prose-img'],
  table: ['ProseTable', 'prose-table'],
  thead: ['ProseThead', 'prose-thead'],
  tbody: ['ProseTbody', 'prose-tbody'],
  tr: ['ProseTr', 'prose-tr'],
  th: ['ProseTh', 'prose-th'],
  td: ['ProseTd', 'prose-td'],
  a: ['ProseA', 'prose-a'],
  blockquote: ['ProseBlockquote', 'prose-blockquote']
}

export function createMDCMarkdownWrapper(
  element: Exclude<MarkdownElement, 'code' | 'callout' | 'kbd' | 'mark' | 'checkbox'>,
  route: ResolvedMarkdownRoute
): Component {
  return defineComponent({
    name: proseNames[element][0],
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => {
        const raw = attrs as Record<string, unknown>
        const projected = projectMarkdownProps(route, element, raw)
        if (!projected.ok) {
          return element === 'hr' || element === 'img'
            ? h(element, raw)
            : h(element, raw, slots.default?.())
        }
        const view = projected.component as Component | string
        if (!projected.passChildren) return h(view, projected.props)
        return typeof view === 'string'
          ? h(view, projected.props, slots.default?.())
          : h(view, projected.props, { default: slots.default })
      }
    }
  })
}

export function collectMDCMarkdownComponents(
  lookup: (element: MarkdownElement) => ResolvedMarkdownRoute | undefined
): Record<string, Component> {
  const out: Record<string, Component> = Object.create(null)
  for (const element of ['hr', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'blockquote'] as const) {
    const route = lookup(element)
    if (!route) continue
    const view = createMDCMarkdownWrapper(element, route)
    out[element] = view
    out[proseNames[element][0]] = view
    out[proseNames[element][1]] = view
  }
  return out
}
