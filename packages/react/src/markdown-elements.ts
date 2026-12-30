import { createElement as h, type ComponentType, type ElementType, type ReactNode } from 'react'
import type { DocNode, ImageNode, TableAlign, TableNode } from '@intelligent-md/core'
import {
  extractTableData,
  projectMarkdownProps,
  resolveMarkdownRoute,
  type Binding,
  type MarkdownElement,
  type MarkdownRoutes,
  type ResolvedMarkdownRoute,
  type Session
} from '@intelligent-md/runtime'

export function lookupReactMarkdownRoute(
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

export function renderRoutedReactElement(
  route: ResolvedMarkdownRoute | undefined,
  element: MarkdownElement,
  data: Record<string, unknown>,
  key: string,
  children?: ReactNode
): ReactNode | undefined {
  if (!route) return undefined
  const projected = projectMarkdownProps(route, element, data)
  if (!projected.ok) return undefined
  const view = projected.component as ElementType
  const props = { ...projected.props, key }
  return projected.passChildren && children !== undefined ? h(view, props, children) : h(view, props)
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

const nativeTag: Record<MarkdownElement, string> = {
  hr: 'hr',
  img: 'img',
  table: 'table',
  thead: 'thead',
  tbody: 'tbody',
  tr: 'tr',
  th: 'th',
  td: 'td',
  a: 'a',
  blockquote: 'blockquote',
  callout: 'aside',
  kbd: 'kbd',
  mark: 'mark',
  code: 'pre',
  checkbox: 'input'
}

export function createMDXMarkdownWrapper(
  element: MarkdownElement,
  route: ResolvedMarkdownRoute
): ComponentType<Record<string, unknown> & { children?: ReactNode }> {
  function MDXMarkdownElement(rawProps: Record<string, unknown> & { children?: ReactNode }) {
    const { children, ...rest } = rawProps
    const projected = projectMarkdownProps(route, element, rest)
    if (!projected.ok) {
      return children === undefined ? h(nativeTag[element], rest) : h(nativeTag[element], rest, children)
    }
    const view = projected.component as ElementType
    return projected.passChildren && children !== undefined
      ? h(view, projected.props, children)
      : h(view, projected.props)
  }
  MDXMarkdownElement.displayName = 'MDXMarkdown_' + element
  return MDXMarkdownElement
}

function createMDXInputWrapper(
  route: ResolvedMarkdownRoute
): ComponentType<Record<string, unknown> & { children?: ReactNode }> {
  function MDXMarkdownInput(rawProps: Record<string, unknown> & { children?: ReactNode }) {
    if (rawProps.type !== 'checkbox') return h('input', rawProps)
    const data = { checked: Boolean(rawProps.checked), disabled: rawProps.disabled !== false }
    const projected = projectMarkdownProps(route, 'checkbox', data)
    if (!projected.ok) return h('input', rawProps)
    return h(projected.component as ElementType, projected.props)
  }
  MDXMarkdownInput.displayName = 'MDXMarkdown_checkbox'
  return MDXMarkdownInput
}

export function collectMDXMarkdownComponents(
  lookup: (element: MarkdownElement) => ResolvedMarkdownRoute | undefined
): Record<string, ComponentType<Record<string, unknown> & { children?: ReactNode }>> {
  const out: Record<string, ComponentType<Record<string, unknown> & { children?: ReactNode }>> = Object.create(null)
  for (const element of ['hr', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'blockquote'] as const) {
    const route = lookup(element)
    if (route) out[element] = createMDXMarkdownWrapper(element, route)
  }
  const checkboxRoute = lookup('checkbox')
  if (checkboxRoute) out.input = createMDXInputWrapper(checkboxRoute)
  return out
}

export type { Binding }
