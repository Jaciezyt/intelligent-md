import type { ComponentContract, DialectsConfig, Json, ResolvedDialects, Shape } from './types.ts'
export type * from './types.ts'

const ALL_DIALECTS_OFF: ResolvedDialects = Object.freeze({
  githubAlerts: false,
  obsidianCallouts: false,
  containers: false,
  mkdocs: false,
  boldCallouts: false,
  kbd: false,
  mark: false,
  autolinkLiterals: false,
  codeMeta: false
})

const DEFAULT_DIALECTS: ResolvedDialects = Object.freeze({
  ...ALL_DIALECTS_OFF,
  codeMeta: true
})

const ALL_DIALECTS_ON: ResolvedDialects = Object.freeze({
  githubAlerts: true,
  obsidianCallouts: true,
  containers: true,
  mkdocs: true,
  boldCallouts: true,
  kbd: true,
  mark: true,
  autolinkLiterals: true,
  codeMeta: true
})

export function resolveDialects(config?: DialectsConfig): ResolvedDialects {
  if (config === undefined) return DEFAULT_DIALECTS
  if (config === false) return ALL_DIALECTS_OFF
  if (config === true) return ALL_DIALECTS_ON
  return {
    githubAlerts: Boolean(config.githubAlerts),
    obsidianCallouts: Boolean(config.obsidianCallouts),
    containers: Boolean(config.containers),
    mkdocs: Boolean(config.mkdocs),
    boldCallouts: Boolean(config.boldCallouts),
    kbd: Boolean(config.kbd),
    mark: Boolean(config.mark),
    autolinkLiterals: Boolean(config.autolinkLiterals),
    codeMeta: config.codeMeta !== false
  }
}

export function mergeDialects(base?: DialectsConfig, override?: DialectsConfig): DialectsConfig | undefined {
  if (override === undefined) return base
  if (typeof override === 'boolean' || base === undefined) return override
  const resolvedBase = resolveDialects(base)
  return { ...resolvedBase, ...override }
}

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

function matchesArray(shape: Extract<Shape, { type: 'array' }>, value: unknown, depth: number): boolean {
  if (!Array.isArray(value) || !within(value.length, shape.minLength, shape.maxLength)) return false
  for (let i = 0; i < value.length; i++) {
    if (value[i] === undefined || !Object.hasOwn(value, i) || !matches(shape.items, value[i], depth + 1)) return false
  }
  return true
}

function matchesObject(shape: Extract<Shape, { type: 'object' }>, value: unknown, depth: number): boolean {
  if (!isObject(value)) return false
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(shape.fields, key) || value[key] === undefined) return false
  }
  for (const [key, field] of Object.entries(shape.fields)) {
    const ok = Object.hasOwn(value, key) ? matches(field, value[key], depth + 1) : !field.required
    if (!ok) return false
  }
  return true
}

function matchesNumber(shape: Extract<Shape, { type: 'number' | 'integer' }>, value: unknown): boolean {
  if (typeof value !== 'number' || !within(value, shape.min, shape.max)) return false
  return shape.type === 'number' || Number.isInteger(value)
}

export function matches(shape: Shape, value: unknown, depth = 0): boolean {
  if (depth > 100) return false
  if (value === undefined) return !shape.required
  if (value === null) return shape.nullable === true
  switch (shape.type) {
    case 'number': case 'integer':
      return matchesNumber(shape, value)
    case 'string':
      return typeof value === 'string' && within(value.length, shape.minLength, shape.maxLength)
    case 'boolean':
      return typeof value === 'boolean'
    case 'enum':
      return shape.values.some(item => item === value)
    case 'array':
      return matchesArray(shape, value, depth)
    case 'object':
      return matchesObject(shape, value, depth)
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

function validateNumberBounds(s: Extract<Shape, { type: 'number' | 'integer' }>, path: string) {
  if (s.min !== undefined) check(Number.isFinite(s.min), `${path}.min`)
  if (s.max !== undefined) check(Number.isFinite(s.max), `${path}.max`)
  check(s.min === undefined || s.max === undefined || s.min <= s.max, `${path}.max`)
}

function validateLengthBounds(s: Extract<Shape, { type: 'string' | 'array' }>, path: string) {
  if (s.minLength !== undefined) check(Number.isSafeInteger(s.minLength) && s.minLength >= 0, `${path}.minLength`)
  if (s.maxLength !== undefined) check(Number.isSafeInteger(s.maxLength) && s.maxLength >= 0, `${path}.maxLength`)
  check(s.minLength === undefined || s.maxLength === undefined || s.minLength <= s.maxLength, `${path}.maxLength`)
}

function validateEnum(s: Extract<Shape, { type: 'enum' }>, path: string) {
  const values = s.values
  check(Array.isArray(values) && values.length > 0, `${path}.values`)
  const seen = new Set<unknown>()
  for (const [i, v] of values.entries()) {
    const valid = typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)
    check(valid && !seen.has(v), `${path}.values[${i}]`)
    seen.add(v)
  }
}

function validateShape(s: Shape, path: string, stack: Set<Shape>) {
  check(isObject(s) && Object.hasOwn(s, 'type'), path, 'expected shape')
  check(!stack.has(s), path, 'cyclic shape')
  stack.add(s)
  if (s.required !== undefined) check(typeof s.required === 'boolean', `${path}.required`)
  if (s.nullable !== undefined) check(typeof s.nullable === 'boolean', `${path}.nullable`)
  switch (s.type) {
    case 'number': case 'integer':
      validateNumberBounds(s, path)
      break
    case 'string':
      validateLengthBounds(s, path)
      break
    case 'array':
      validateLengthBounds(s, path)
      validateShape(s.items, `${path}.items`, stack)
      break
    case 'boolean':
      break
    case 'enum':
      validateEnum(s, path)
      break
    case 'object':
      validateFields(s.fields, `${path}.fields`, stack)
      break
    default:
      throw new ContractError(`${path}.type`, 'unknown shape')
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

function sameObjectDomain(a: Record<string, Shape>, b: Record<string, Shape>): boolean {
  if (Object.keys(a).length !== Object.keys(b).length) return false
  for (const [key, field] of Object.entries(a)) {
    if (!Object.hasOwn(b, key)) return false
    const other = b[key]
    if (Boolean(field.required) !== Boolean(other.required) || !sameDomain(field, other)) return false
  }
  return true
}

function sameLength(a: { minLength?: number; maxLength?: number }, b: { minLength?: number; maxLength?: number }): boolean {
  return (a.minLength ?? 0) === (b.minLength ?? 0) && a.maxLength === b.maxLength
}

function sameEnum(a: readonly (string | number | boolean)[], b: readonly (string | number | boolean)[]): boolean {
  return a.length === b.length && a.every(v => b.includes(v))
}

function sameNumber(a: Extract<Shape, { type: 'number' | 'integer' }>, b: Shape): boolean {
  return b.type === a.type && a.min === b.min && a.max === b.max
}

// Defaults and top-level presence do not change the domain of a model update.
function sameDomain(a: Shape, b: Shape): boolean {
  if (Boolean(a.nullable) !== Boolean(b.nullable) || a.type !== b.type) return false
  switch (a.type) {
    case 'boolean':
      return true
    case 'number': case 'integer':
      return sameNumber(a, b)
    case 'enum':
      return b.type === 'enum' && sameEnum(a.values, b.values)
    case 'string':
      return b.type === 'string' && sameLength(a, b)
    case 'array':
      return b.type === 'array' && sameLength(a, b) && sameDomain(a.items, b.items)
    case 'object':
      return b.type === 'object' && sameObjectDomain(a.fields, b.fields)
  }
}

function resolvePropPath(props: Record<string, Shape>, fieldPath: string): Shape | undefined {
  const segments = fieldPath.split('.')
  let current: Shape | undefined = Object.hasOwn(props, segments[0]) ? props[segments[0]] : undefined
  for (let i = 1; i < segments.length && current; i++) {
    const seg = segments[i]
    if (current.type === 'array') current = current.items
    if (current.type === 'object' && Object.hasOwn(current.fields, seg)) current = current.fields[seg]
    else return undefined
  }
  return current
}

function validatePropPathList(c: ComponentContract, list: unknown, path: string) {
  check(Array.isArray(list), path)
  for (const [i, fieldPath] of list.entries()) {
    check(typeof fieldPath === 'string' && fieldPath.length > 0 && Boolean(resolvePropPath(c.props, fieldPath)),
      `${path}[${i}]`)
  }
}

function validatePartialPreview(
  c: ComponentContract,
  preview: { partial: true; atomic?: readonly string[]; require?: readonly string[] },
  path: string
) {
  const keys = Object.keys(preview)
  check(keys.every(k => k === 'partial' || k === 'atomic' || k === 'require') && preview.partial === true, path)
  if (preview.atomic !== undefined) validatePropPathList(c, preview.atomic, `${path}.atomic`)
  if (preview.require !== undefined) validatePropPathList(c, preview.require, `${path}.require`)
}

function validateItemPreview(c: ComponentContract, preview: { items: string }, path: string) {
  check(isObject(preview) && Object.keys(preview).length === 1 && typeof preview.items === 'string', path)
  const field = c.props[preview.items]
  check(c.content === 'none' && field?.type === 'array' && field.required && field.items.type === 'object', `${path}.items`)
}

function validatePresentationFlags(c: ComponentContract, path: string) {
  const interactive = Boolean(c.model || c.events || c.actions || c.services || c.requires)
  if (c.layout !== undefined) check(c.layout === true && c.content !== 'inline' && !interactive, `${path}.layout`)
  if (c.preview === undefined) return
  const external = Boolean(c.actions || c.services || c.requires)
  check(!external, `${path}.preview`)
  if (c.preview === true || c.preview === 'partial') return
  check(isObject(c.preview), `${path}.preview`)
  if ('partial' in c.preview) validatePartialPreview(c, c.preview, `${path}.preview`)
  else validateItemPreview(c, c.preview, `${path}.preview`)
}

function validateContractGroups(c: ComponentContract, path: string) {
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
}

function validateModel(c: ComponentContract, path: string) {
  if (c.model === undefined) return
  check(isObject(c.model), `${path}.model`)
  const { prop, event } = c.model
  check(isKey(prop) && Object.hasOwn(c.props, prop), `${path}.model.prop`, 'unknown prop')
  check(isKey(event) && c.events && Object.hasOwn(c.events, event), `${path}.model.event`, 'unknown event')
  check(sameDomain(c.props[prop]!, c.events[event]!), `${path}.model.event`, 'incompatible model shapes')
}

function validateServicesAndRequires(c: ComponentContract, path: string) {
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

function validateContract(c: ComponentContract, path: string) {
  check(['none', 'inline', 'blocks'].includes(c.content), `${path}.content`)
  validateContractGroups(c, path)
  validatePresentationFlags(c, path)
  validateModel(c, path)
  validateServicesAndRequires(c, path)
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
