import { kebab, type Shape } from '@intelligent-md/core'
import type { Binding } from './registration.ts'
import type { Scheduler } from './services.ts'

export type PromptOptions = { format: 'mdx' | 'mdc'; documentId?: string }

const math = { inline: '$...$', display: '$$\n...\n$$' }
const syntax = {
  mdx: { indent: 0, math, block: '<Tag>\n{children}\n</Tag>', leaf: '<Tag />', string: 'key="value"', json: 'key={JSON}' },
  mdc: { indent: 0, math, block: '::tag{attrs}\n{children}\n::', nested: ':::tag{attrs}\n{children}\n:::', string: 'key="value"', json: ":key='JSON'" }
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

function projectComponent(binding: Binding, services: Scheduler, documentId: string) {
  const { contract } = binding
  const props = fieldsOf(contract.props, key => isAllowed(contract, services, documentId, 'props', key))
  if (Object.keys(contract.props).some(key => contract.props[key].required && !Object.hasOwn(props, key))) return undefined
  const { content, model } = contract
  if (model && !Object.hasOwn(props, model.prop)) return undefined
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

export function generatePrompt(table: ReadonlyMap<string, Binding>, services: Scheduler,
  { format, documentId = '' }: PromptOptions): string {
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  const components: Record<string, unknown> = Object.create(null)
  let hasModel = false
  let hasActions = false
  let hasPress = false
  for (const name of [...table.keys()].sort()) {
    const binding = table.get(name)!
    if (binding.component === null || (format === 'mdx' && !/^[A-Z]/.test(name))) continue
    const projected = projectComponent(binding, services, documentId)
    if (!projected) continue
    hasModel ||= projected.hasModel
    hasPress ||= projected.hasPress
    hasActions ||= projected.hasActions
    components[format === 'mdx' ? name : kebab(name)] = projected.entry
  }
  const attributes = buildPromptAttributes(hasModel, hasActions, hasPress)
  const hasComponents = Object.keys(components).length > 0
  return JSON.stringify({ format, ...(hasComponents && { syntax: syntax[format], attributes }), components })
}
