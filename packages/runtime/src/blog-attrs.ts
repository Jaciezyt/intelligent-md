import { isJson, isKey, isObject, kebab, matches, parseLiteral, type ComponentContract, type Json } from '@intelligent-md/core'

export type ExtractedBlogAttrs = {
  id?: string
  bind?: string
  action?: string
  args?: Record<string, Json>
  props: Record<string, Json>
  extra: Record<string, unknown>
}

export function copyJson(value: Json): Json {
  return typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value
}

function normalizeBlogPropValue(
  raw: unknown,
  colonPrefixed: boolean,
  shape: ComponentContract['props'][string] | undefined
): unknown {
  if (raw === undefined) return undefined
  if (typeof raw === 'string' && (colonPrefixed || (shape && shape.type !== 'string' && shape.type !== 'enum'))) {
    try {
      return parseLiteral(raw)
    } catch {
      return raw
    }
  }
  return raw
}

function buildPropAliases(contract: ComponentContract): Map<string, string> {
  const aliases = new Map<string, string>()
  for (const key of Object.keys(contract.props)) {
    aliases.set(key, key)
    aliases.set(kebab(key), key)
  }
  return aliases
}

function assignReservedAttr(out: ExtractedBlogAttrs, key: string, rawVal: unknown, colon: boolean): boolean {
  if (key === 'id' || key === 'bind') {
    if (typeof rawVal === 'string' && isKey(rawVal)) out[key] = rawVal
    return true
  }
  if (key === 'action') {
    if (typeof rawVal === 'string') out.action = rawVal
    return true
  }
  if (key === 'args') {
    const decoded = normalizeBlogPropValue(rawVal, colon || typeof rawVal === 'string', undefined)
    if (isObject(decoded) && isJson(decoded)) out.args = decoded as Record<string, Json>
    return true
  }
  return false
}

export function extractBlogAttrs(raw: Record<string, unknown>, contract: ComponentContract): ExtractedBlogAttrs {
  const aliases = buildPropAliases(contract)
  const out: ExtractedBlogAttrs = { props: {}, extra: {} }

  for (const [rawKey, rawVal] of Object.entries(raw)) {
    if (rawVal === undefined) continue
    const colon = rawKey.startsWith(':')
    const cleanKey = colon ? rawKey.slice(1) : rawKey
    if (assignReservedAttr(out, cleanKey, rawVal, colon)) continue
    const propName = aliases.get(cleanKey)
    if (propName) {
      const shape = contract.props[propName]
      const decoded = normalizeBlogPropValue(rawVal, colon, shape)
      if (isJson(decoded) && matches(shape, decoded)) out.props[propName] = decoded
      continue
    }
    out.extra[rawKey] = rawVal
  }

  for (const [key, field] of Object.entries(contract.props)) {
    if (!Object.hasOwn(out.props, key) && field.default !== undefined) {
      out.props[key] = copyJson(field.default)
    }
  }
  return out
}
