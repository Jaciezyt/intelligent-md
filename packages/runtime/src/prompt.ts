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

export function generatePrompt(table: ReadonlyMap<string, Binding>, services: Scheduler,
  { format, documentId = '' }: PromptOptions): string {
  if (format !== 'mdx' && format !== 'mdc') throw new TypeError('Expected mdx or mdc')
  const components: Record<string, unknown> = Object.create(null)
  let hasModel = false
  let hasActions = false
  let hasPress = false
  for (const name of [...table.keys()].sort()) {
    const { contract, component } = table.get(name)!
    if (component === null || (format === 'mdx' && !/^[A-Z]/.test(name))) continue
    const { content, model, requires } = contract
    const allowed = (group: 'props' | 'actions', key: string) => {
      const deps = requires?.[group]
      return !deps || !Object.hasOwn(deps, key) || deps[key].every(service => services.allows(contract, documentId, service))
    }
    const props = fieldsOf(contract.props, key => allowed('props', key))
    if (Object.keys(contract.props).some(key => contract.props[key].required && !Object.hasOwn(props, key))) continue
    if (model && !Object.hasOwn(props, model.prop)) continue
    const actions = fieldsOf(contract.actions ?? {}, key => allowed('actions', key))
    const bindable = !!model
    const events = fieldsOf(contract.events ?? {}, key => key !== model?.event || !!bindable)
    hasModel ||= !!bindable
    hasPress ||= Object.hasOwn(events, 'press')
    hasActions ||= Object.keys(actions).length > 0
    components[format === 'mdx' ? name : kebab(name)] = {
      content,
      props,
      ...(bindable && { model: { prop: model.prop, event: model.event } }),
      ...(Object.keys(events).length && { events }),
      ...(Object.keys(actions).length && { actions })
    }
  }
  const attributes = {
    id: { type: 'string', unique: true },
    ...(hasModel && { bind: { type: 'string', requires: 'model' } }),
    ...(hasActions && hasPress && {
      action: { type: 'string', pattern: '<id>.<action>', requires: 'events.press' },
      args: { type: 'object', schema: '<target>.actions.<action>' }
    })
  }
  return JSON.stringify({ format, ...(Object.keys(components).length && { syntax: syntax[format], attributes }), components })
}
