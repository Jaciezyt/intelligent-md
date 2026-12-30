import { stringify as stringifyYaml } from 'yaml'
import {
  kebab,
  type ComponentContract,
  type ComponentNode,
  type Diagnostic,
  type DialectsConfig,
  type DocNode,
  type DocumentTree,
  type Json
} from '@intelligent-md/core'
import { parse, type ImagePolicy, type ParseLimits } from './index.ts'
import { serializeBlocks, serializeInlineNodes, type MarkdownSerializeContext } from './serialize-markdown.ts'

export type SerializeMode = 'interactive' | 'static'
export type MdcPropsStyle = 'auto' | 'inline' | 'yaml'
export type ActionFallback = 'strip-attrs' | 'text' | 'drop'
export type ImportSpec = string | { from: string; imported?: string }
export type WrapperSpec = string | { name: string; props?: Record<string, Json> }

export type SerializeOptions = {
  format: 'mdx' | 'mdc'
  mode?: SerializeMode
  catalog?: readonly ComponentContract[]
  state?: Readonly<Record<string, Json>>
  frontmatter?: Record<string, Json> | false
  imports?: Readonly<Record<string, ImportSpec>>
  componentMap?: Readonly<Record<string, string>>
  mdcProps?: MdcPropsStyle
  wrapper?: WrapperSpec
  actionFallback?: ActionFallback
}

export type ConvertInput = Omit<SerializeOptions, 'format' | 'catalog'> & {
  source: string
  from: 'mdx' | 'mdc'
  to: 'mdx' | 'mdc'
  catalog: readonly ComponentContract[]
  recoverDisplayProps?: boolean
  images?: ImagePolicy
  dialects?: DialectsConfig
  limits?: ParseLimits
}

export type ConvertResult = {
  content: string
  tree: DocumentTree
  diagnostics: Diagnostic[]
}

function isSimpleQuotedString(value: string): boolean {
  return !/["\r\n\u2028\u2029]/.test(value) && !value.endsWith('\\')
}

function isSimpleMdcInlineString(value: string): boolean {
  return !/["\\\r\n\u2028\u2029]/.test(value)
}

function canUseMdcInlineValue(value: Json): boolean {
  if (typeof value === 'string') return isSimpleMdcInlineString(value)
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return true
  const raw = JSON.stringify(value)
  return !raw.includes("'") && !raw.includes('\\')
}

function formatMdxAttr(key: string, value: Json): string {
  if (typeof value === 'string' && isSimpleQuotedString(value)) return `${key}="${value}"`
  return `${key}={${JSON.stringify(value)}}`
}

function formatMdcAttr(key: string, value: Json): string {
  if (typeof value === 'string' && isSimpleQuotedString(value)) return `${key}="${value}"`
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return `:${key}="${JSON.stringify(value)}"`
  const json = JSON.stringify(value)
  return `:${key}='${json.replace(/'/g, "\\'")}'`
}

function isPlainInlineParagraph(nodes: readonly DocNode[]): boolean {
  if (nodes.length !== 1 || nodes[0].type !== 'paragraph') return false
  return !nodes[0].children.some(child => child.type === 'break')
}

function computeMdcLevel(node: ComponentNode, skipActions: boolean): number {
  let deepest = 0
  const visit = (children: readonly DocNode[]) => {
    for (const child of children) {
      if (child.type === 'component') {
        if (skipActions && child.action) continue
        const level = computeMdcLevel(child, skipActions)
        if (level > deepest) deepest = level
      } else if ('children' in child) {
        visit(child.children)
      }
    }
  }
  visit(node.children)
  return deepest === 0 ? 2 : deepest + 1
}

function resolveAttrs(
  node: ComponentNode,
  mode: SerializeMode,
  contract: ComponentContract | undefined,
  state: Readonly<Record<string, Json>> | undefined
): Array<[string, Json]> {
  const props: Record<string, Json> = { ...node.props }
  if (mode === 'static' && node.bind && contract?.model && state && Object.hasOwn(state, node.bind)) {
    props[contract.model.prop] = state[node.bind]
  }
  const entries: Array<[string, Json]> = []
  if (mode === 'interactive') {
    if (node.id !== undefined) entries.push(['id', node.id])
    if (node.bind !== undefined) entries.push(['bind', node.bind])
    if (node.action !== undefined) entries.push(['action', node.action])
    if (node.args !== undefined) entries.push(['args', node.args])
  }
  for (const key of Object.keys(props).sort()) {
    entries.push([key, props[key]])
  }
  return entries
}

function renderMdxComponent(
  tag: string,
  attrs: Array<[string, Json]>,
  node: ComponentNode,
  contract: ComponentContract | undefined,
  ctx: MarkdownSerializeContext
): string {
  const attrText = attrs.length ? ' ' + attrs.map(([k, v]) => formatMdxAttr(k, v)).join(' ') : ''
  if (contract?.content === 'none' || node.children.length === 0) return `<${tag}${attrText} />`
  if (contract?.content === 'inline' && isPlainInlineParagraph(node.children)) {
    const inline = serializeInlineNodes((node.children[0] as Extract<DocNode, { type: 'paragraph' }>).children, ctx)
    return `<${tag}${attrText}>${inline}</${tag}>`
  }
  const body = serializeBlocks(node.children, ctx)
  return `<${tag}${attrText}>\n\n${body}\n\n</${tag}>`
}

function renderMdcComponent(
  tag: string,
  attrs: Array<[string, Json]>,
  node: ComponentNode,
  opts: { level: number; mdcProps: MdcPropsStyle },
  ctx: MarkdownSerializeContext
): string {
  const fence = ':'.repeat(opts.level)
  const useYaml = attrs.length > 0 && (
    opts.mdcProps === 'yaml'
    || (opts.mdcProps === 'auto' && attrs.some(([, v]) => !canUseMdcInlineValue(v)))
  )
  const lines: string[] = []
  if (useYaml) {
    lines.push(`${fence}${tag}`)
    const obj = Object.fromEntries(attrs)
    const yamlBody = stringifyYaml(obj, { lineWidth: 0 }).trimEnd()
    lines.push('---', yamlBody, '---')
  } else {
    const attrText = attrs.length ? `{${attrs.map(([k, v]) => formatMdcAttr(k, v)).join(' ')}}` : ''
    lines.push(`${fence}${tag}${attrText}`)
  }
  const body = serializeBlocks(node.children, ctx)
  if (body) lines.push(body)
  lines.push(fence)
  return lines.join('\n')
}

function buildImportLines(used: ReadonlySet<string>, imports: Readonly<Record<string, ImportSpec>>): string[] {
  const defaults: Array<{ local: string; from: string }> = []
  const named = new Map<string, Array<{ imported: string; local: string }>>()
  for (const name of [...used].sort()) {
    const spec = imports[name]
    if (!spec) continue
    if (typeof spec === 'string') {
      defaults.push({ local: name, from: spec })
    } else if (!spec.imported || spec.imported === 'default') {
      defaults.push({ local: name, from: spec.from })
    } else {
      const list = named.get(spec.from) ?? []
      list.push({ imported: spec.imported, local: name })
      named.set(spec.from, list)
    }
  }
  const lines: string[] = []
  for (const item of defaults.sort((a, b) => a.from.localeCompare(b.from) || a.local.localeCompare(b.local))) {
    lines.push(`import ${item.local} from ${JSON.stringify(item.from)}`)
  }
  for (const from of [...named.keys()].sort()) {
    const entries = named.get(from)!.sort((a, b) => a.local.localeCompare(b.local))
    const specifiers = entries.map(e => (e.imported === e.local ? e.local : `${e.imported} as ${e.local}`)).join(', ')
    lines.push(`import { ${specifiers} } from ${JSON.stringify(from)}`)
  }
  return lines
}

function resolveFrontmatter(tree: DocumentTree, option: SerializeOptions['frontmatter']): Record<string, Json> | undefined {
  if (option === false) return undefined
  if (option && tree.frontmatter) return { ...tree.frontmatter, ...option }
  return option ?? tree.frontmatter
}

function wrapMdxBody(body: string, wrapper: WrapperSpec, used: Set<string>): string {
  const name = typeof wrapper === 'string' ? wrapper : wrapper.name
  const props = typeof wrapper === 'string' ? undefined : wrapper.props
  used.add(name)
  const entries = props ? Object.keys(props).sort().map(k => formatMdxAttr(k, props[k])) : []
  const attrText = entries.length ? ' ' + entries.join(' ') : ''
  return body ? `<${name}${attrText}>\n\n${body}\n\n</${name}>` : `<${name}${attrText} />`
}

function assembleSections(
  tree: DocumentTree,
  options: SerializeOptions,
  body: string,
  used: ReadonlySet<string>
): string {
  const sections: string[] = []
  const fm = resolveFrontmatter(tree, options.frontmatter)
  if (fm && Object.keys(fm).length > 0) {
    sections.push(`---\n${stringifyYaml(fm, { lineWidth: 0 }).trimEnd()}\n---`)
  }
  if (options.format === 'mdx' && options.imports) {
    const importLines = buildImportLines(used, options.imports)
    if (importLines.length) sections.push(importLines.join('\n'))
  }
  if (body) sections.push(body)
  return sections.length ? sections.join('\n\n') + '\n' : ''
}

export function serialize(tree: DocumentTree, options: SerializeOptions): string {
  const { format, state, componentMap, wrapper } = options
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  const mode: SerializeMode = options.mode ?? 'interactive'
  const mdcProps: MdcPropsStyle = options.mdcProps ?? 'auto'
  const actionFallback: ActionFallback = options.actionFallback ?? 'strip-attrs'
  const contracts = new Map<string, ComponentContract>((options.catalog ?? []).map(c => [c.name, c]))
  const used = new Set<string>()
  const skipDroppedActions = mode === 'static' && actionFallback === 'drop'

  const ctx: MarkdownSerializeContext = {
    format,
    serializeComponent(node) {
      if (mode === 'static' && node.action) {
        if (actionFallback === 'drop') return undefined
        if (actionFallback === 'text') return serializeBlocks(node.children, ctx)
      }
      const contract = contracts.get(node.name)
      const mapped = componentMap?.[node.name] ?? node.name
      const attrs = resolveAttrs(node, mode, contract, state)
      if (format === 'mdx') {
        used.add(mapped)
        return renderMdxComponent(mapped, attrs, node, contract, ctx)
      }
      const tag = kebab(mapped)
      used.add(tag)
      return renderMdcComponent(tag, attrs, node, { level: computeMdcLevel(node, skipDroppedActions), mdcProps }, ctx)
    }
  }

  let body = serializeBlocks(tree.children, ctx)
  if (format === 'mdx' && wrapper) body = wrapMdxBody(body, wrapper, used)
  return assembleSections(tree, options, body, used)
}

export function convert(input: ConvertInput): ConvertResult {
  const { source, from, to, catalog, recoverDisplayProps, images, dialects, limits, ...rest } = input
  const parsed = parse({ source, format: from, catalog, final: true, recoverDisplayProps, images, dialects, limits })
  const content = serialize(parsed.tree, { ...rest, format: to, catalog })
  return { content, tree: parsed.tree, diagnostics: parsed.diagnostics }
}
