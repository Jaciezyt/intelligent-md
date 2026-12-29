import { kebab, type Shape } from '@intelligent-md/core'
import type { Binding } from './registration.ts'
import type { Scheduler } from './services.ts'

export type PromptMode = 'interactive' | 'static'
export type PromptOptions = {
  format: 'mdx' | 'mdc'
  documentId?: string
  mode?: PromptMode
  frontmatter?: boolean | readonly string[]
}

const math = { inline: '$...$', display: '$$\n...\n$$' }
const syntax = {
  mdx: {
    indent: 0,
    math,
    block: '<Tag>\n\n{children}\n\n</Tag>',
    leaf: '<Tag />',
    string: 'key="value"',
    json: 'key={JSON}'
  },
  mdc: {
    indent: 0,
    math,
    block: '::tag{attrs}\n{children}\n::',
    nested: ':::outer{attrs}\n::inner{attrs}\n::\n:::',
    string: 'key="value"',
    json: ":key='JSON'"
  }
}

// Project the type explicitly. Registration objects and arbitrary host metadata are private.
function shapeOf(field: Shape): Shape {
  const { required, nullable, default: value } = field
  const common = { required, nullable, default: value }
  switch (field.type) {
    case 'integer': case 'number': return { type: field.type, min: field.min, max: field.max, ...common }
    case 'boolean': return { type: 'boolean', ...common }
    case 'string': return { type: 'string', minLength: field.minLength, maxLength: field.maxLength, ...common }
    case 'enum': return { type: 'enum', values: field.values, ...common }
    case 'object': return { type: 'object', fields: fieldsOf(field.fields), ...common }
    case 'array': return { type: 'array', items: shapeOf(field.items), minLength: field.minLength, maxLength: field.maxLength, ...common }
  }
}

function fieldsOf(fields: Record<string, Shape>, allowed?: (key: string) => boolean): Record<string, Shape> {
  return Object.fromEntries(Object.keys(fields).sort().filter(key => !allowed || allowed(key))
    .map(key => [key, shapeOf(fields[key])]))
}

function isAllowed(
  contract: Binding['contract'],
  services: Scheduler,
  documentId: string,
  group: 'props' | 'actions',
  key: string
): boolean {
  const deps = contract.requires?.[group]
  return !deps || !Object.hasOwn(deps, key) || deps[key].every(service => services.allows(contract, documentId, service))
}

function projectComponent(binding: Binding, services: Scheduler, documentId: string, staticMode: boolean) {
  const { contract } = binding
  const props = fieldsOf(contract.props, key => isAllowed(contract, services, documentId, 'props', key))
  if (Object.keys(contract.props).some(key => contract.props[key].required && !Object.hasOwn(props, key))) return undefined
  const { content, model } = contract
  if (model && !Object.hasOwn(props, model.prop)) return undefined
  if (staticMode) {
    return {
      hasModel: false,
      hasPress: false,
      hasActions: false,
      entry: { content, props }
    }
  }
  const actions = fieldsOf(contract.actions ?? {}, key => isAllowed(contract, services, documentId, 'actions', key))
  const events = fieldsOf(contract.events ?? {})
  return {
    hasModel: Boolean(model),
    hasPress: Object.hasOwn(events, 'press'),
    hasActions: Object.keys(actions).length > 0,
    entry: {
      content,
      props,
      ...(model && { model: { prop: model.prop, event: model.event } }),
      ...(Object.keys(events).length && { events }),
      ...(Object.keys(actions).length && { actions })
    }
  }
}

function buildPromptAttributes(hasModel: boolean, hasActions: boolean, hasPress: boolean) {
  return {
    id: { type: 'string', unique: true },
    ...(hasModel && { bind: { type: 'string', requires: 'model' } }),
    ...(hasActions && hasPress && {
      action: { type: 'string', pattern: '<id>.<action>', requires: 'events.press' },
      args: { type: 'object', schema: '<target>.actions.<action>' }
    })
  }
}

function resolveFrontmatterHint(frontmatter: PromptOptions['frontmatter']): true | { fields: string[] } | undefined {
  if (frontmatter === true) return true
  if (Array.isArray(frontmatter) && frontmatter.length > 0) return { fields: [...frontmatter] }
  return undefined
}

function collectPromptComponents(
  table: ReadonlyMap<string, Binding>,
  services: Scheduler,
  opts: { format: 'mdx' | 'mdc'; documentId: string; staticMode: boolean }
) {
  const components: Record<string, unknown> = Object.create(null)
  let hasModel = false
  let hasActions = false
  let hasPress = false
  for (const name of [...table.keys()].sort()) {
    const binding = table.get(name)!
    if (binding.component === null || (opts.format === 'mdx' && !/^[A-Z]/.test(name))) continue
    const projected = projectComponent(binding, services, opts.documentId, opts.staticMode)
    if (!projected) continue
    hasModel ||= projected.hasModel
    hasPress ||= projected.hasPress
    hasActions ||= projected.hasActions
    components[opts.format === 'mdx' ? name : kebab(name)] = projected.entry
  }
  return { components, hasModel, hasActions, hasPress }
}

function buildSyntaxBlock(
  format: 'mdx' | 'mdc',
  hasComponents: boolean,
  frontmatter: PromptOptions['frontmatter']
) {
  const fm = resolveFrontmatterHint(frontmatter)
  if (!hasComponents && fm === undefined) return undefined
  return { ...(hasComponents ? syntax[format] : {}), ...(fm !== undefined ? { frontmatter: fm } : {}) }
}

export function generatePrompt(table: ReadonlyMap<string, Binding>, services: Scheduler,
  { format, documentId = '', mode = 'interactive', frontmatter }: PromptOptions): string {
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  if (mode !== 'interactive' && mode !== 'static') throw new TypeError('Expected interactive or static mode')
  const staticMode = mode === 'static'
  const { components, hasModel, hasActions, hasPress } = collectPromptComponents(table, services, { format, documentId, staticMode })
  const attributes = staticMode ? undefined : buildPromptAttributes(hasModel, hasActions, hasPress)
  const hasComponents = Object.keys(components).length > 0
  const syntaxBlock = buildSyntaxBlock(format, hasComponents, frontmatter)
  return JSON.stringify({
    format,
    ...(staticMode && { mode: 'static' }),
    ...(syntaxBlock && { syntax: syntaxBlock }),
    ...(hasComponents && attributes && { attributes }),
    components
  })
}
