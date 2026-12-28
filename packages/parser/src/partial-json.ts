import { matches, parseLiteral, type Json, type Shape } from '@intelligent-md/core'
import { normalizeMath } from './attributes.ts'

export type PartialCtx = {
  recoverMath: boolean
  atomic: ReadonlySet<string>
}

export type PartialJsonResult = { value?: Json; invalid?: boolean }

export function skipWs(text: string, pos: number): number {
  while (pos < text.length && /\s/.test(text[pos])) pos++
  return pos
}

export function trimHighSurrogate(text: string): string {
  return text.length > 0 && /[\uD800-\uDBFF]/.test(text[text.length - 1]) ? text.slice(0, -1) : text
}

export function trimTrailingSlash(text: string): string {
  let slashes = 0
  for (let i = text.length - 1; i >= 0 && text[i] === '\\'; i--) slashes++
  return slashes % 2 === 1 ? text.slice(0, -1) : text
}

// Trim any unclosed inline math ($...$ or \(...\)) so streaming text never flashes raw TeX.
export function trimUnclosedMath(text: string): string {
  let dollar = -1
  let paren = -1
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') {
      const next = text[i + 1]
      if (dollar < 0 && paren < 0 && next === '(') paren = i
      else if (paren >= 0 && next === ')') paren = -1
      i++
      continue
    }
    if (ch === '$' && paren < 0) {
      if (dollar >= 0) dollar = -1
      else if (!/[ \t]/.test(text[i + 1] ?? '')) dollar = i
    }
  }
  if (paren >= 0) return text.slice(0, paren)
  return dollar >= 0 ? text.slice(0, dollar) : text
}

function endOfJsonString(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') i++
    else if (ch === '"') return i + 1
  }
  return -1
}

function endOfJsonContainer(text: string, start: number): number {
  let depth = 0
  let inString = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (ch === '\\') i++
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{' || ch === '[') depth++
    else if (ch === '}' || ch === ']') depth--
    if (depth === 0) return i + 1
  }
  return -1
}

// Primitives touching EOF without a delimiter stay incomplete so numbers never jitter.
function endOfJsonValue(text: string, start: number): number {
  const ch = text[start]
  if (ch === '"') return endOfJsonString(text, start)
  if (ch === '{' || ch === '[') return endOfJsonContainer(text, start)
  let i = start
  while (i < text.length && !/[\s,\]}]/.test(text[i])) i++
  return i < text.length ? i : -1
}

function parseCompleteJson(raw: string, shape: Shape, recoverMath: boolean): PartialJsonResult {
  try {
    const normalized = recoverMath ? normalizeMath(raw, true) : raw
    const parsed = parseLiteral(normalized)
    return matches(shape, parsed) ? { value: parsed } : { invalid: true }
  } catch {
    return { invalid: true }
  }
}

function scanJsonEscape(text: string, i: number, recoverMath: boolean): number | 'stop' | 'invalid' {
  if (i + 1 >= text.length) return 'stop'
  const next = text[i + 1]
  if (next === 'u') {
    if (i + 5 >= text.length) return 'stop'
    if (/^[\da-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) return i + 5
    return recoverMath ? i + 1 : 'invalid'
  }
  return '"\\/bfnrt'.includes(next) || recoverMath ? i + 1 : 'invalid'
}

function safeJsonStringPrefix(text: string, start: number, recoverMath: boolean): string | undefined {
  let safeEnd = start + 1
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') return text.slice(start + 1, i)
    if (ch.charCodeAt(0) < 0x20) return undefined
    if (ch === '\\') {
      const next = scanJsonEscape(text, i, recoverMath)
      if (next === 'stop') break
      if (next === 'invalid') return undefined
      i = next
    }
    safeEnd = i + 1
  }
  return trimHighSurrogate(text.slice(start + 1, safeEnd))
}

function decodePartialJsonString(text: string, start: number, recoverMath: boolean): string | undefined {
  const body = safeJsonStringPrefix(text, start, recoverMath)
  if (body === undefined) return undefined
  const attempt = (candidate: string) => {
    const literal = '"' + candidate + '"'
    const parsed = parseLiteral(recoverMath ? normalizeMath(literal, true) : literal)
    return typeof parsed === 'string' ? trimUnclosedMath(parsed) : undefined
  }
  try {
    return attempt(body)
  } catch {
    if (!recoverMath) return undefined
    const cut = trimUnclosedMath(body)
    if (cut === body) return undefined
    try {
      return attempt(trimTrailingSlash(cut))
    } catch {
      return undefined
    }
  }
}

function checkIncompletePrimitive(
  text: string,
  shape: Extract<Shape, { type: 'number' | 'integer' | 'boolean' | 'enum' }>
): PartialJsonResult {
  const rest = text.trimEnd()
  if (!rest) return {}
  if (shape.type === 'number' || shape.type === 'integer') {
    return /^-?(?:0|[1-9]\d*)?(?:\.\d*)?(?:[eE][+-]?\d*)?$/.test(rest) && /^[-0-9]/.test(rest) ? {} : { invalid: true }
  }
  if (shape.type === 'boolean') return 'true'.startsWith(rest) || 'false'.startsWith(rest) ? {} : { invalid: true }
  return {}
}

function parsePartialStringValue(text: string, pos: number, shape: Extract<Shape, { type: 'string' }>, recoverMath: boolean): PartialJsonResult {
  if (text[pos] !== '"') return { invalid: true }
  const decoded = decodePartialJsonString(text, pos, recoverMath)
  if (decoded === undefined) return { invalid: true }
  if (shape.maxLength !== undefined && decoded.length > shape.maxLength) return { invalid: true }
  return decoded.length ? { value: decoded } : {}
}

function nextContainerPos(text: string, end: number, closer: string): number | 'done' | 'invalid' {
  const pos = skipWs(text, end)
  if (pos >= text.length || text[pos] === closer) return 'done'
  return text[pos] === ',' ? skipWs(text, pos + 1) : 'invalid'
}

function parsePartialArray(
  text: string,
  start: number,
  shape: Extract<Shape, { type: 'array' }>,
  ctx: PartialCtx,
  fieldPath: string
): PartialJsonResult {
  if (text[start] !== '[') return { invalid: true }
  const items: Json[] = []
  let pos = skipWs(text, start + 1)
  while (pos < text.length && text[pos] !== ']') {
    const end = endOfJsonValue(text, pos)
    if (end < 0) {
      if (shape.maxLength !== undefined && items.length >= shape.maxLength) return { invalid: true }
      const part = parsePartialJson(text, pos, shape.items, ctx, fieldPath)
      if (part.invalid) return { invalid: true }
      if (part.value !== undefined) items.push(part.value)
      break
    }
    const done = parseCompleteJson(text.slice(pos, end), shape.items, ctx.recoverMath)
    if (done.invalid) return { invalid: true }
    items.push(done.value!)
    if (shape.maxLength !== undefined && items.length > shape.maxLength) return { invalid: true }
    const next = nextContainerPos(text, end, ']')
    if (next === 'invalid') return { invalid: true }
    if (next === 'done') break
    pos = next
  }
  return items.length ? { value: items } : {}
}

function readObjectKey(text: string, pos: number, shape: Extract<Shape, { type: 'object' }>, obj: Record<string, Json>) {
  if (text[pos] !== '"') return { invalid: true as const }
  const keyEnd = endOfJsonString(text, pos)
  if (keyEnd < 0) return {}
  let key: Json
  try {
    key = parseLiteral(text.slice(pos, keyEnd))
  } catch {
    return { invalid: true as const }
  }
  if (typeof key !== 'string' || !Object.hasOwn(shape.fields, key) || Object.hasOwn(obj, key)) return { invalid: true as const }
  const colonPos = skipWs(text, keyEnd)
  if (colonPos >= text.length) return {}
  if (text[colonPos] !== ':') return { invalid: true as const }
  const valPos = skipWs(text, colonPos + 1)
  return valPos < text.length ? { key, valPos } : {}
}

function parsePartialObject(
  text: string,
  start: number,
  shape: Extract<Shape, { type: 'object' }>,
  ctx: PartialCtx,
  fieldPath: string
): PartialJsonResult {
  if (text[start] !== '{') return { invalid: true }
  const obj: Record<string, Json> = {}
  let pos = skipWs(text, start + 1)
  while (pos < text.length && text[pos] !== '}') {
    const header = readObjectKey(text, pos, shape, obj)
    if (header.invalid) return { invalid: true }
    if (!header.key) break
    const { key, valPos } = header
    const fieldShape = shape.fields[key]
    const valEnd = endOfJsonValue(text, valPos)
    if (valEnd < 0) {
      const part = parsePartialJson(text, valPos, fieldShape, ctx, fieldPath ? `${fieldPath}.${key}` : key)
      if (part.invalid) return { invalid: true }
      if (part.value !== undefined) obj[key] = part.value
      break
    }
    const done = parseCompleteJson(text.slice(valPos, valEnd), fieldShape, ctx.recoverMath)
    if (done.invalid) return { invalid: true }
    obj[key] = done.value!
    const next = nextContainerPos(text, valEnd, '}')
    if (next === 'invalid') return { invalid: true }
    if (next === 'done') break
    pos = next
  }
  return Object.keys(obj).length ? { value: obj } : {}
}

export function parsePartialJson(text: string, start: number, shape: Shape, ctx: PartialCtx, fieldPath: string): PartialJsonResult {
  const pos = skipWs(text, start)
  if (pos >= text.length) return {}
  const completeEnd = endOfJsonValue(text, pos)
  if (completeEnd > 0) return parseCompleteJson(text.slice(pos, completeEnd), shape, ctx.recoverMath)
  if (shape.nullable && 'null'.startsWith(text.slice(pos).trimEnd())) return {}
  if (ctx.atomic.has(fieldPath)) return {}
  if (shape.type === 'string') return parsePartialStringValue(text, pos, shape, ctx.recoverMath)
  if (shape.type === 'array') return parsePartialArray(text, pos, shape, ctx, fieldPath)
  if (shape.type === 'object') return parsePartialObject(text, pos, shape, ctx, fieldPath)
  return checkIncompletePrimitive(text.slice(pos), shape)
}
