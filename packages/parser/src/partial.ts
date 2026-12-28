import {
  kebab,
  matches,
  type ComponentContract,
  type Json,
  type RangeInSource,
  type Shape
} from '@intelligent-md/core'
import {
  JSON_INFER_TYPES,
  normalizeMath,
  parseValue,
  readToken,
  RESERVED,
  SCALAR_TYPES
} from './attributes.ts'
import {
  parsePartialJson,
  skipWs,
  trimHighSurrogate,
  trimTrailingSlash,
  trimUnclosedMath,
  type PartialCtx,
  type PartialJsonResult
} from './partial-json.ts'

export { trimUnclosedMath } from './partial-json.ts'

export type PartialAttributeInput = {
  raw: string
  base: number
  format: 'mdx' | 'mdc'
  contract: ComponentContract
  recoverDisplayProps: boolean
  atomic: ReadonlySet<string>
  allowReserved: boolean
}

export type PartialAttributeResult = {
  props: Record<string, Json>
  fields: Map<string, RangeInSource>
}

function decodePlainPartialString(raw: string, shape: Shape, recoverMath: boolean, isAtomic: boolean): PartialJsonResult {
  if (shape.type === 'enum') return {}
  if (shape.type !== 'string') return { invalid: true }
  if (isAtomic) return {}
  const safe = trimHighSurrogate(trimTrailingSlash(raw))
  const normalized = recoverMath ? normalizeMath(safe, false) : safe
  const clean = trimUnclosedMath(normalized)
  if (shape.maxLength !== undefined && clean.length > shape.maxLength) return { invalid: true }
  return clean.length ? { value: clean } : {}
}

function isPartialMdcJson(colon: boolean, body: string, shape: Shape, recover: boolean): boolean {
  const inferred = recover && !colon && JSON_INFER_TYPES.has(shape.type)
  const plain = recover && colon && shape.type === 'string' && !/^\s*(?:["[{]|null\s*$)/.test(body)
  return (colon && !plain) || inferred
}

function parseIncompleteAttrValue(
  input: PartialAttributeInput,
  key: string,
  colon: boolean,
  valueStart: number,
  shape: Shape
): PartialJsonResult {
  const { raw, format, recoverDisplayProps: recover, atomic } = input
  if (valueStart >= raw.length) return {}
  const ch = raw[valueStart]
  const ctx: PartialCtx = { recoverMath: recover, atomic }
  if (format === 'mdx') {
    if (ch === '{') return parsePartialJson(raw, valueStart + 1, shape, ctx, key)
    if (ch === '"' || ch === "'") return decodePlainPartialString(raw.slice(valueStart + 1), shape, recover, atomic.has(key))
    return { invalid: true }
  }
  if (ch === '"' || ch === "'") {
    const body = raw.slice(valueStart + 1)
    if (isPartialMdcJson(colon, body, shape, recover)) return parsePartialJson(raw, valueStart + 1, shape, ctx, key)
    return decodePlainPartialString(body, shape, recover, atomic.has(key))
  }
  return recover && SCALAR_TYPES.has(shape.type) ? {} : { invalid: true }
}

function assignCompleteAttr(
  input: PartialAttributeInput,
  attr: { key: string; colon: boolean; offset: number; valueStart: number; shape: Shape },
  out: PartialAttributeResult
): number | 'stop' | 'fail' | undefined {
  const { raw, base, format, recoverDisplayProps: recover } = input
  const complete = readToken(raw, attr.valueStart, format, Boolean(recover && SCALAR_TYPES.has(attr.shape.type)))
  if (!complete) return undefined
  if (complete.bare && complete.end === raw.length) return 'stop'
  try {
    const decoded = parseValue(format, attr.colon, complete, recover ? attr.shape : undefined)
    if (!matches(attr.shape, decoded.parsed)) return 'fail'
    out.props[attr.key] = decoded.parsed
    out.fields.set(`props.${attr.key}`, { start: base + attr.offset, end: base + complete.end })
    return complete.end
  } catch {
    return 'fail'
  }
}

function handlePartialAttr(
  input: PartialAttributeInput,
  offset: number,
  propNames: Map<string, string>,
  out: PartialAttributeResult
): number | 'stop' | 'fail' {
  const { raw, base, format, contract, allowReserved } = input
  const tail = raw.slice(offset)
  const match = /^(:?)([a-zA-Z][\w-]*)\s*=\s*/.exec(tail)
  if (!match) return /^(?:\/|:?[a-zA-Z]?[\w-]*\s*)$/.test(tail) ? 'stop' : 'fail'
  if (format === 'mdx' && match[1]) return 'fail'
  const colon = Boolean(match[1])
  const key = propNames.get(match[2]) ?? match[2]
  const valueStart = offset + match[0].length
  if (RESERVED.includes(key)) {
    if (!allowReserved) return 'fail'
    const token = readToken(raw, valueStart, format, false)
    return token ? token.end : 'stop'
  }
  if (!Object.hasOwn(contract.props, key) || out.fields.has(`props.${key}`)) return 'fail'
  const shape = contract.props[key]
  const done = assignCompleteAttr(input, { key, colon, offset, valueStart, shape }, out)
  if (done !== undefined) return done
  const partial = parseIncompleteAttrValue(input, key, colon, valueStart, shape)
  if (partial.invalid) return 'fail'
  if (partial.value !== undefined) {
    out.props[key] = partial.value
    out.fields.set(`props.${key}`, { start: base + offset, end: base + raw.length })
  }
  return 'stop'
}

export function parsePartialAttributes(input: PartialAttributeInput): PartialAttributeResult | undefined {
  const propNames = new Map<string, string>()
  for (const key of Object.keys(input.contract.props)) {
    propNames.set(key, key)
    propNames.set(kebab(key), key)
  }
  const out: PartialAttributeResult = { props: {}, fields: new Map() }
  let offset = skipWs(input.raw, 0)
  while (offset < input.raw.length) {
    const step = handlePartialAttr(input, offset, propNames, out)
    if (step === 'fail') return undefined
    if (step === 'stop') break
    offset = skipWs(input.raw, step)
  }
  return out
}
