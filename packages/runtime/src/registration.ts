import { ContractError, createCatalog, isJson, isObject, kebab, type ComponentContract, type Json } from '@intelligent-md/core'
import { layouts, type LayoutName } from './layouts.ts'

type Logical = Omit<ComponentContract, 'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'>
// Host adapters may accept a narrower input, e.g. a single number.
type Converter = { convert(value: unknown): unknown }['convert']
type Mappings = {
  props: Record<string, string>
  events: Record<string, string>
  encode: Record<string, Converter>
  decode: Record<string, Converter>
}
export type Fallback = string | ((props: Readonly<Record<string, Json>>, content: string) => string)
export type Registration = Partial<Mappings> & Pick<ComponentContract, 'actions' | 'services' | 'requires'> & {
  component: unknown
  contract?: Logical
  preview?: ComponentContract['preview'] | false
  fallback?: Fallback
  skeleton?: unknown
}
export type ComponentRegistry = Record<string, Registration | object | string | null>
export type Binding = Readonly<Mappings & {
  contract: ComponentContract
  component: unknown
  fallback?: Fallback
  skeleton?: unknown
  version: number
  builtinLayout?: LayoutName
}>

const builtin = Symbol('builtin layout')

const standard = new Map<string, Logical>([
  ['Card', { content: 'blocks', props: { title: { type: 'string' } } }],
  ['Button', { content: 'inline', props: {}, events: { press: { type: 'object', fields: {} } } }],
  ['Slider', {
    content: 'none',
    model: { prop: 'value', event: 'change' },
    events: { change: { type: 'number' } },
    props: {
      value: { type: 'number', default: 0 },
      label: { type: 'string' },
      min: { type: 'number', default: 0 },
      max: { type: 'number', default: 100 },
      step: { type: 'number', default: 1 }
    }
  }]
])

export function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

// Compare JSON independent of object key order; adapter functions compare by identity.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]))
  return isObject(a) && isObject(b) && Object.keys(a).length === Object.keys(b).length
    && Object.keys(a).every(k => Object.hasOwn(b, k) && equal(a[k], b[k]))
}

function applyDefaultPreview(item: Registration, layout: boolean, contract: ComponentContract) {
  if (item.preview !== undefined) {
    if (item.preview !== false) contract.preview = item.preview
    return
  }
  const external = Boolean(contract.actions || contract.services?.length || contract.requires)
  if (!layout && !external) contract.preview = true
}

function logical(name: string, item: Registration): ComponentContract {
  const layout = item.contract === undefined && Object.hasOwn(layouts, name)
  const fallback = layout ? layouts[name as LayoutName] : standard.get(name)
  const base = item.contract === undefined ? fallback : item.contract
  const path = `components.${name}.contract`
  if (item.contract === undefined && fallback === undefined) {
    throw new ContractError(
      path,
      'missing logical contract (provide `contract` explicitly or enable compile-time auto-generation via `@intelligent-md/compiler/vite`)'
    )
  }
  if (!isObject(base)) throw new ContractError(path, 'expected logical contract')
  for (const field of Object.keys(base)) {
    if (!['content', 'props', 'events', 'model', 'aliases', 'description', 'examples'].includes(field)) {
      throw new ContractError(`${path}.${field}`, 'unexpected contract field')
    }
  }
  const contract: ComponentContract = { ...base, name }
  if (layout) contract.layout = true
  for (const field of ['actions', 'services', 'requires'] as const) {
    if (item[field] !== undefined) Object.assign(contract, { [field]: item[field] })
  }
  applyDefaultPreview(item, layout, contract)
  if (!isJson(contract)) throw new ContractError(path, 'expected pure JSON')
  return freeze(JSON.parse(JSON.stringify(contract)))
}

const groups = ['props', 'events', 'encode', 'decode'] as const
type MappingGroup = typeof groups[number]

function isValidTarget(group: MappingGroup, target: unknown): boolean {
  if (group === 'encode' || group === 'decode') return typeof target === 'function'
  return typeof target === 'string' && /^[A-Za-z_][\w:.-]*$/.test(target) && target !== '__proto__'
}

function validateUniqueTargets(fields: Record<string, unknown>, map: Record<string, unknown>, path: string) {
  const used = new Set<string>()
  for (const key of Object.keys(fields)) {
    const target = Object.hasOwn(map, key) ? map[key] as string : key
    if (used.has(target)) throw new ContractError(`${path}.${key}`, 'duplicate target')
    used.add(target)
  }
}

function mappings(item: Registration, contract: ComponentContract): Mappings {
  const result: Mappings = { props: {}, events: {}, encode: {}, decode: {} }
  for (const group of groups) {
    const fields = group === 'props' || group === 'encode' ? contract.props : contract.events ?? {}
    const path = `components.${contract.name}.${group}`
    const map = item[group] === undefined ? {} : item[group]
    if (!isObject(map)) throw new ContractError(path, 'expected mapping')
    for (const [key, target] of Object.entries(map)) {
      if (!Object.hasOwn(fields, key)) throw new ContractError(`${path}.${key}`, 'unknown logical field')
      if (!isValidTarget(group, target)) throw new ContractError(`${path}.${key}`, 'invalid mapping')
    }
    if (group === 'props' || group === 'events') validateUniqueTargets(fields, map, path)
    Object.assign(result[group], map)
  }
  return freeze(result)
}

function collectEntries(components: ComponentRegistry, includeLayouts: boolean) {
  const entries = Object.entries(components).map(([name, raw]) => {
    const item: Registration = isObject(raw) && Object.hasOwn(raw, 'component') ? raw as Registration : { component: raw }
    if (item.component === undefined) throw new ContractError(`components.${name}.component`, 'expected view or null')
    return { item, contract: logical(name, item) }
  })
  if (!includeLayouts) return entries
  const declared = new Set(entries.flatMap(({ contract }) => [
    contract.name,
    kebab(contract.name),
    ...(Array.isArray(contract.aliases) ? contract.aliases : [])
  ]))
  for (const name of Object.keys(layouts)) {
    // A pre-existing Grid, grid or host alias takes precedence.
    if (declared.has(name) || declared.has(kebab(name))) continue
    const item = { component: builtin }
    entries.push({ item, contract: logical(name, item) })
  }
  return entries
}

function isValidSkeleton(value: unknown): boolean {
  if (value === undefined || typeof value === 'boolean' || typeof value === 'function') return true
  return typeof value === 'object' && value !== null
}

function isSameBinding(old: Binding, item: Registration, maps: Mappings): boolean {
  return old.component === item.component && old.fallback === item.fallback
    && old.skeleton === item.skeleton && groups.every(k => equal(old[k], maps[k]))
}

function buildBinding(item: Registration, contract: ComponentContract, old: Binding | undefined): Binding {
  const { name } = contract
  const maps = mappings(item, contract)
  if (item.fallback !== undefined && typeof item.fallback !== 'string' && typeof item.fallback !== 'function') {
    throw new ContractError(`components.${name}.fallback`, 'expected string or function')
  }
  if (!isValidSkeleton(item.skeleton)) {
    throw new ContractError(`components.${name}.skeleton`, 'expected boolean or component')
  }
  if (old && isSameBinding(old, item, maps)) return old
  return Object.freeze({
    ...maps,
    component: item.component,
    contract: old?.contract ?? contract,
    version: (old?.version ?? 0) + 1,
    ...(item.fallback !== undefined ? { fallback: item.fallback } : {}),
    ...(item.skeleton !== undefined ? { skeleton: item.skeleton } : {}),
    ...(item.component === builtin ? { builtinLayout: name as LayoutName } : {})
  })
}

export function register(components: ComponentRegistry, previous?: ReadonlyMap<string, Binding>, includeLayouts = true) {
  if (!isObject(components)) throw new ContractError('components', 'expected component table')
  const entries = collectEntries(components, includeLayouts)
  createCatalog(entries.map(entry => entry.contract))
  const next = new Map<string, Binding>()
  for (const { item, contract } of entries) {
    const old = previous?.get(contract.name)
    if (previous && (!old || !equal(contract, old.contract))) {
      throw new ContractError(`components.${contract.name}.contract`, 'new runtime required')
    }
    next.set(contract.name, buildBinding(item, contract, old))
  }
  if (previous && next.size !== previous.size) throw new ContractError('components', 'new runtime required')
  return next
}
