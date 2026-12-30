import {
  ContractError,
  isObject,
  matches,
  type ComponentContract,
  type DocNode,
  type TableAlign,
  type TableNode
} from '@intelligent-md/core'
import type { Binding } from './registration.ts'

export type MarkdownElement =
  | 'hr'
  | 'img'
  | 'table'
  | 'thead'
  | 'tbody'
  | 'tr'
  | 'th'
  | 'td'
  | 'a'
  | 'blockquote'
  | 'callout'
  | 'kbd'
  | 'mark'
  | 'code'
  | 'checkbox'

export type MarkdownTableData = {
  headers: readonly string[]
  rows: readonly (readonly string[])[]
  records: readonly Record<string, string>[]
  align: readonly TableAlign[]
}

export type MarkdownElementSpec = {
  component: unknown
  props?: Record<string, string>
  encode?: Record<string, (value: unknown) => unknown>
  mapProps?: (data: Record<string, unknown>) => Record<string, unknown>
}

export type MarkdownRouteTarget =
  | false
  | string
  | object
  | ((props: Record<string, unknown>) => unknown)
  | MarkdownElementSpec

export type MarkdownRoutes = Partial<Record<MarkdownElement, MarkdownRouteTarget>>

export type ResolvedMarkdownRoute =
  | { kind: 'binding'; binding: Binding; spec?: MarkdownElementSpec }
  | { kind: 'direct'; component: unknown; spec?: MarkdownElementSpec }

export type ProjectedMarkdownRender =
  | { ok: true; component: unknown; props: Record<string, unknown>; passChildren: boolean }
  | { ok: false }

const MARKDOWN_ELEMENTS = new Set<string>([
  'hr', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'blockquote', 'callout', 'kbd', 'mark', 'code', 'checkbox'
])

function isSpec(value: unknown): value is MarkdownElementSpec {
  return isObject(value) && Object.hasOwn(value, 'component')
}

export function validateMarkdownRoutes(routes: MarkdownRoutes | undefined, table: ReadonlyMap<string, Binding>) {
  if (routes === undefined) return
  if (!isObject(routes)) throw new ContractError('markdown', 'expected markdown route map')
  for (const [key, target] of Object.entries(routes)) {
    if (!MARKDOWN_ELEMENTS.has(key)) throw new ContractError(`markdown.${key}`, 'unknown markdown element')
    if (target === undefined || target === false) continue
    const ref = isSpec(target) ? target.component : target
    if (typeof ref === 'string' && /^[A-Z]/.test(ref) && !table.has(ref)) {
      throw new ContractError(`markdown.${key}`, `unknown registered component "${ref}"`)
    }
  }
}

function canAutoRouteImage(contract: ComponentContract): boolean {
  if (!Object.hasOwn(contract.props, 'src')) return false
  for (const [key, shape] of Object.entries(contract.props)) {
    if (key !== 'src' && shape.required && shape.default === undefined) return false
  }
  return true
}

function canAutoRouteTable(contract: ComponentContract): boolean {
  if (contract.content !== 'blocks') return false
  for (const shape of Object.values(contract.props)) {
    if (shape.required && shape.default === undefined) return false
  }
  return true
}

function resolveAutoRoute(
  element: MarkdownElement,
  lookup: (name: string) => Binding | undefined
): ResolvedMarkdownRoute | undefined {
  if (element === 'hr') {
    const b = lookup('Divider')
    return b && !b.builtinLayout && b.component !== null ? { kind: 'binding', binding: b } : undefined
  }
  if (element === 'img') {
    const b = lookup('Image')
    return b && b.component !== null && canAutoRouteImage(b.contract) ? { kind: 'binding', binding: b } : undefined
  }
  if (element === 'table') {
    const b = lookup('Table')
    return b && b.component !== null && canAutoRouteTable(b.contract) ? { kind: 'binding', binding: b } : undefined
  }
  return undefined
}

export function resolveMarkdownRoute(
  element: MarkdownElement,
  routes: MarkdownRoutes | undefined,
  lookup: (name: string) => Binding | undefined
): ResolvedMarkdownRoute | undefined {
  const target = routes?.[element]
  if (target === false) return undefined
  if (target === undefined) return resolveAutoRoute(element, lookup)
  if (typeof target === 'string') {
    const b = lookup(target)
    if (b) return b.component !== null ? { kind: 'binding', binding: b } : undefined
    return { kind: 'direct', component: target }
  }
  if (isSpec(target)) {
    if (target.component === null || target.component === undefined) return undefined
    if (typeof target.component === 'string') {
      const b = lookup(target.component)
      if (b) return b.component !== null ? { kind: 'binding', binding: b, spec: target } : undefined
    }
    return { kind: 'direct', component: target.component, spec: target }
  }
  return { kind: 'direct', component: target }
}

function nodePlainText(node: DocNode): string {
  if ('value' in node) return node.value
  if ('children' in node) return plainText(node.children)
  return ''
}

function plainText(nodes: readonly DocNode[]): string {
  return nodes.map(nodePlainText).join('')
}

export function extractTableData(node: TableNode): MarkdownTableData {
  const [head, ...body] = node.children
  const headers = head ? head.children.map(cell => plainText(cell.children).trim()) : []
  const rows = body.map(row => row.children.map(cell => plainText(cell.children).trim()))
  const records = rows.map(cells => {
    const record: Record<string, string> = {}
    for (let i = 0; i < headers.length; i++) {
      const key = headers[i] || `col${i + 1}`
      record[key] = cells[i] ?? ''
    }
    return record
  })
  const align = node.align ?? Array.from({ length: headers.length }, () => null)
  return { headers, rows, records, align }
}

function readLogicalField(element: MarkdownElement, propName: string, data: Record<string, unknown>): unknown {
  if (Object.hasOwn(data, propName)) return data[propName]
  if (element === 'table') {
    if (propName === 'data') return data.records
    if (propName === 'columns') return data.headers
  }
  if (element === 'img' && propName === 'url') return data.src
  return undefined
}

function applyMapping(
  logical: Record<string, unknown>,
  propsMap?: Record<string, string>,
  encodeMap?: Record<string, (v: unknown) => unknown>
): { ok: true; props: Record<string, unknown> } | { ok: false } {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(logical)) {
    if (value === undefined) continue
    const target = propsMap?.[key] ?? key
    const encoder = encodeMap?.[key]
    try {
      out[target] = encoder ? encoder(value) : value
    } catch {
      return { ok: false }
    }
  }
  return { ok: true, props: out }
}

function projectBindingRoute(
  binding: Binding,
  spec: MarkdownElementSpec | undefined,
  element: MarkdownElement,
  data: Record<string, unknown>
): ProjectedMarkdownRender {
  if (binding.component === null) return { ok: false }
  const logical: Record<string, unknown> = {}
  for (const [key, shape] of Object.entries(binding.contract.props)) {
    const raw = readLogicalField(element, key, data)
    if (raw !== undefined && matches(shape, raw)) {
      logical[key] = raw
    } else if (shape.default !== undefined) {
      logical[key] = shape.default
    } else if (shape.required) {
      return { ok: false }
    }
  }
  const mergedProps = spec?.props ? { ...binding.props, ...spec.props } : binding.props
  const mergedEncode = spec?.encode ? { ...binding.encode, ...spec.encode } : binding.encode
  const encoded = applyMapping(logical, mergedProps, mergedEncode)
  if (!encoded.ok) return { ok: false }
  return {
    ok: true,
    component: binding.component,
    props: encoded.props,
    passChildren: binding.contract.content !== 'none'
  }
}

function defaultDirectProps(element: MarkdownElement, data: Record<string, unknown>): Record<string, unknown> {
  if (
    element === 'hr'
    || element === 'blockquote'
    || element === 'table'
    || element === 'thead'
    || element === 'tbody'
    || element === 'tr'
  ) return {}
  return data
}

export function projectMarkdownProps(
  resolved: ResolvedMarkdownRoute,
  element: MarkdownElement,
  data: Record<string, unknown>
): ProjectedMarkdownRender {
  const spec = resolved.spec
  if (spec?.mapProps) {
    try {
      const mapped = spec.mapProps(data)
      const component = resolved.kind === 'binding' ? resolved.binding.component : resolved.component
      const passChildren = resolved.kind === 'binding'
        ? resolved.binding.contract.content !== 'none'
        : element !== 'hr' && element !== 'img' && element !== 'checkbox'
      return { ok: true, component, props: mapped, passChildren }
    } catch {
      return { ok: false }
    }
  }
  if (resolved.kind === 'binding') return projectBindingRoute(resolved.binding, spec, element, data)
  const raw = defaultDirectProps(element, data)
  const encoded = applyMapping(raw, spec?.props, spec?.encode)
  if (!encoded.ok) return { ok: false }
  return {
    ok: true,
    component: resolved.component,
    props: encoded.props,
    passChildren: element !== 'hr' && element !== 'img' && element !== 'checkbox'
  }
}
