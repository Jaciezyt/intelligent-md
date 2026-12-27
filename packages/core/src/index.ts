import type { ComponentContract, Json, Shape } from './types.ts'
export type * from './types.ts'

export function isJson(v: unknown, depth = 0): v is Json {
  if (depth > 100) return false
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      if (!Object.hasOwn(v, i) || !isJson(v[i], depth + 1)) return false
    }
    return true
  }
  if (isObject(v)) return Object.values(v).every(x => isJson(x, depth + 1))
  return v === null || typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v)
}
export function parseLiteral(raw: string): Json {
  const v: unknown = JSON.parse(raw)
  if (!isJson(v)) throw new TypeError('Expected finite JSON within depth 100')
  return v
}
export function isKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(value)
}

export function kebab(name: string): string {
  return name.replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/_/g, '-').toLowerCase()
}

export function isObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === null || proto === Object.prototype
}

function within(n: number, min = -Infinity, max = Infinity): boolean {
  return Number.isFinite(n) && min <= n && n <= max
}

export function matches(shape: Shape, value: unknown, depth = 0): boolean {
  if (depth > 100) return false
  if (value === undefined) return !shape.required
  if (value === null) return shape.nullable === true
  switch (shape.type) {
    case 'number': case 'integer':
      return typeof value === 'number' && within(value, shape.min, shape.max)
        && (shape.type === 'number' || Number.isInteger(value))
    case 'string':
      return typeof value === 'string' && within(value.length, shape.minLength, shape.maxLength)
    case 'boolean': return typeof value === 'boolean'
    case 'enum': return shape.values.some(item => item === value)
    case 'array':
      if (!Array.isArray(value) || !within(value.length, shape.minLength, shape.maxLength)) return false
      for (let i = 0; i < value.length; i++) {
        if (value[i] === undefined || !Object.hasOwn(value, i) || !matches(shape.items, value[i], depth + 1)) return false
      }
      return true
    case 'object':
      return isObject(value) && Object.keys(value).every(key => Object.hasOwn(shape.fields, key) && value[key] !== undefined)
        && Object.entries(shape.fields).every(([key, field]) => Object.hasOwn(value, key)
          ? matches(field, value[key], depth + 1) : !field.required)
  }
}

export class ContractError extends Error {
  readonly path: string
  constructor(path: string, message: string) {
    super(`${path}: ${message}`)
    this.name = 'ContractError'
    this.path = path
  }
}

function check(ok: unknown, path: string, message = 'invalid declaration'): asserts ok {
  if (!ok) throw new ContractError(path, message)
}

export function assertShape(shape: Shape, path = 'shape') {
  validateShape(shape, path, new Set())
}

function validateShape(s: Shape, path: string, stack: Set<Shape>) {
  check(isObject(s) && Object.hasOwn(s, 'type'), path, 'expected shape')
  check(!stack.has(s), path, 'cyclic shape')
  stack.add(s)
  for (const key of ['required', 'nullable'] as const) {
    if (s[key] !== undefined) check(typeof s[key] === 'boolean', `${path}.${key}`)
  }
  switch (s.type) {
    case 'number': case 'integer':
      for (const key of ['min', 'max'] as const) {
        if (s[key] !== undefined) check(Number.isFinite(s[key]), `${path}.${key}`)
      }
      check(s.min === undefined || s.max === undefined || s.min <= s.max, `${path}.max`)
      break
    case 'array': case 'string':
      for (const key of ['minLength', 'maxLength'] as const) {
        const n = s[key]
        if (n !== undefined) check(Number.isSafeInteger(n) && n >= 0, `${path}.${key}`)
      }
      check(s.minLength === undefined || s.maxLength === undefined || s.minLength <= s.maxLength, `${path}.maxLength`)
      if (s.type === 'array') validateShape(s.items, `${path}.items`, stack)
      break
    case 'boolean': break
    case 'enum': {
      const values = s.values
      check(Array.isArray(values) && values.length > 0, `${path}.values`)
      const seen = new Set<unknown>()
      for (const [i, v] of values.entries()) {
        check((typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)) && !seen.has(v), `${path}.values[${i}]`)
        seen.add(v)
      }
      break
    }
    case 'object': validateFields(s.fields, `${path}.fields`, stack)
      break
    default: throw new ContractError(`${path}.type`, 'unknown shape')
  }
  stack.delete(s)
  if (s.default !== undefined) check(isJson(s.default) && matches(s, s.default), `${path}.default`, 'default does not match shape')
}

function validateFields(fields: Record<string, Shape>, path: string, stack: Set<Shape>) {
  check(isObject(fields), path, 'expected field map')
  for (const [key, shape] of Object.entries(fields)) {
    check(isKey(key), `${path}.${key}`)
    validateShape(shape, `${path}.${key}`, stack)
  }
}

// Defaults and top-level presence do not change the domain of a model update.
function sameDomain(a: Shape, b: Shape): boolean {
  if (!!a.nullable !== !!b.nullable || a.type !== b.type) return false
  switch (a.type) {
    case 'boolean': return true
    case 'number': case 'integer': return b.type === a.type && a.min === b.min && a.max === b.max
    case 'enum': return b.type === 'enum' && a.values.length === b.values.length && a.values.every(v => b.values.includes(v))
    case 'string': case 'array':
      return b.type === a.type && (a.minLength ?? 0) === (b.minLength ?? 0) && a.maxLength === b.maxLength
        && (a.type === 'string' || (b.type === 'array' && sameDomain(a.items, b.items)))
    case 'object':
      return b.type === 'object' && Object.keys(a.fields).length === Object.keys(b.fields).length
        && Object.entries(a.fields).every(([key, field]) => {
          const other = b.fields[key]
          return Object.hasOwn(b.fields, key) && !!other && !!field.required === !!other.required && sameDomain(field, other)
        })
  }
}

function validateContract(c: ComponentContract, path: string) {
  check(['none', 'inline', 'blocks'].includes(c.content), `${path}.content`)
  if (c.layout !== undefined) {
    check(c.layout === true && c.content !== 'inline' && !c.model && !c.events && !c.actions && !c.services && !c.requires, `${path}.layout`)
  }
  if (c.preview !== undefined) {
    check(c.preview === true && !c.model && !c.events && !c.actions && !c.services && !c.requires, `${path}.preview`)
  }
  const names = new Set(['id', 'bind', 'action', 'args'])
  for (const group of ['props', 'events', 'actions'] as const) {
    const fields = c[group]
    if (group !== 'props' && fields === undefined) continue
    check(fields !== undefined, `${path}.${group}`)
    validateFields(fields, `${path}.${group}`, new Set())
    for (const [key, shape] of Object.entries(fields)) {
      const fieldPath = `${path}.${group}.${key}`
      if (group === 'actions') check(shape.type === 'object', `${fieldPath}.type`, 'expected object')
      if (group === 'props') {
        const alias = kebab(key)
        check(!names.has(alias), fieldPath, 'reserved or duplicate prop alias')
        names.add(alias)
      }
    }
  }
  if (c.model !== undefined) {
    check(isObject(c.model), `${path}.model`)
    const { prop, event } = c.model
    check(isKey(prop) && Object.hasOwn(c.props, prop), `${path}.model.prop`, 'unknown prop')
    check(isKey(event) && c.events && Object.hasOwn(c.events, event), `${path}.model.event`, 'unknown event')
    check(sameDomain(c.props[prop]!, c.events[event]!), `${path}.model.event`, 'incompatible model shapes')
  }
  const services = new Set<string>()
  check(c.services === undefined || Array.isArray(c.services), `${path}.services`)
  for (const [i, service] of (c.services ?? []).entries()) {
    check(typeof service === 'string' && service.split('.').every(isKey) && !services.has(service), `${path}.services[${i}]`)
    services.add(service)
  }
  if (c.requires === undefined) return
  check(isObject(c.requires), `${path}.requires`)
  for (const [group, deps] of Object.entries(c.requires)) {
    const base = `${path}.requires.${group}`
    check((group === 'props' || group === 'actions') && isObject(deps), base)
    const fields = c[group]
    for (const [key, list] of Object.entries(deps)) {
      check(fields && Object.hasOwn(fields, key) && Array.isArray(list), `${base}.${key}`)
      for (const [i, service] of list.entries()) {
        check(services.has(service), `${base}.${key}[${i}]`, 'undeclared service')
      }
    }
  }
}

/** Registration is atomic: all checks run against a fresh, local index. */
export function createCatalog(contracts: readonly ComponentContract[]): ReadonlyMap<string, ComponentContract> {
  const index = new Map<string, ComponentContract>()
  for (const [i, contract] of contracts.entries()) {
    check(isObject(contract) && isKey(contract.name), 'contracts[' + i + '].name')
    const { name, aliases = [] } = contract
    check(!index.has(name), name + '.name', 'duplicate name')
    check(Array.isArray(aliases), name + '.aliases')
    const names = new Set<string>()
    for (const [j, alias] of aliases.entries()) {
      check(typeof alias === 'string' && /^[a-z][a-z0-9-]*$/.test(alias) && !names.has(alias) && !index.has(alias),
        name + '.aliases[' + j + ']', 'invalid or duplicate alias')
      names.add(alias)
    }
    names.add(kebab(name))
    check(!index.has(kebab(name)), name + '.aliases.' + kebab(name), 'duplicate automatic alias')
    validateContract(contract, name)
    index.set(name, contract)
    for (const alias of names) index.set(alias, contract)
  }
  return index
}
