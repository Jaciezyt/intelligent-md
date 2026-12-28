import {
  isKey,
  isObject,
  kebab,
  matches,
  parseLiteral,
  type ComponentContract,
  type ComponentNode,
  type Diagnostic,
  type Json,
  type RangeInSource,
  type Shape
} from '@intelligent-md/core'

export const RESERVED = ['id', 'bind', 'action', 'args']

export type AttributeInput = {
  raw: string
  base: number
  format: 'mdx' | 'mdc'
  contract: ComponentContract
  node: ComponentNode
  fields: Map<string, RangeInSource>
  diagnostics: Diagnostic[]
  recoverDisplayProps: boolean
  previewItems?: string
}

type AttributeState = AttributeInput & {
  props: Map<string, string>
  valid: boolean
  disable: boolean
}

// Scan quoted delimiters and nested braces without interpreting their contents.
export function endOfValue(text: string, start: number): number {
  let depth = 0
  let quote = ''
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '{') depth++
    else if (ch === '}') depth--
    if (!depth && !quote) return i + 1
  }
  return -1
}

// Only the content of a delimited inline formula can need TeX repair.
// Repair before JSON.parse: \frac, \neq or \times would silently turn into
// control characters. Keep valid JSON escapes and TeX row breaks intact.
export function normalizeMath(value: string, json: boolean): string {
  if (!value.includes('\\') || !(value.includes('$') || value.includes('\\('))) return value
  function formulas(text: string) {
    // Match paired \(…\) with the same number of slashes on both sides.
    // A later opening delimiter starts its own candidate.
    const pairs = /(?<!\\)(\\{1,2})\(((?:(?!\\{1,2}\()[^$\r\n])+?)(?<!\\)\1\)/g
    const delimited = text.replace(pairs, (_, _slashes, tex: string) => '$' + tex.trim() + '$')
    return delimited.replace(/(?<![\\$])\$(?![\s$])(?:\\[^\r\n]|[^$\\\r\n])+(?<!\s)\$/g, math => {
      if (json) return math.replace(/(?<!\\)\\(?!u[\da-fA-F]{4})(?=[A-Za-z]{2}|[ ,;!{}])/g, '\\\\')
      return math.includes('\\begin{') ? math : math.replace(/(?<!\\)\\\\(?=[A-Za-z])/g, '\\')
    })
  }
  return json ? value.replace(/"(?:\\.|[^"\\])*"/g, formulas) : formulas(value)
}

function recordError(
  state: AttributeState,
  field: string | undefined,
  range: RangeInSource,
  code: string,
  message: string
) {
  let recovery: Diagnostic['recovery'] = 'text'
  let resolvedCode = code
  if (field && code !== 'INVALID_ATTRIBUTE') {
    const shape = Object.hasOwn(state.contract.props, field) ? state.contract.props[field] : undefined
    if (field === 'args' || field === 'action') {
      state.disable = true
      recovery = 'disable'
      resolvedCode = 'INVALID_ACTION'
    } else if (shape && !shape.required && shape.default !== undefined && code !== 'DUPLICATE_PROP') {
      state.node.props[field] = JSON.parse(JSON.stringify(shape.default))
      recovery = 'default'
    } else if (state.contract.layout && !RESERVED.includes(field) && (!shape || code === 'DUPLICATE_PROP')) {
      // A typo in a presentation field must not turn a complete subtree into text.
      recovery = 'keep'
    }
  }
  state.diagnostics.push({ code: resolvedCode, message, stage: 'parse', severity: 'error', recovery, range })
  if (recovery === 'text') state.valid = false
}

export const SCALAR_TYPES = new Set(['number', 'integer', 'boolean'])
export const JSON_INFER_TYPES = new Set(['number', 'integer', 'boolean', 'array', 'object'])

export function readToken(raw: string, offset: number, format: 'mdx' | 'mdc', scalar: boolean) {
  const ch = raw[offset]
  const brace = ch === '{'
  const quoted = ch === '"' || ch === "'"
  if (quoted || (brace && format === 'mdx')) {
    const end = endOfValue(raw, offset)
    if (end <= offset || (end < raw.length && !/\s/.test(raw[end]))) return undefined
    return { end, value: raw.slice(offset + 1, end - 1), brace, bare: false }
  }
  if (format !== 'mdc' || !scalar || brace) return undefined
  const len = /^\S+/.exec(raw.slice(offset))?.[0].length ?? 0
  if (!len) return undefined
  return { end: offset + len, value: raw.slice(offset, offset + len), brace: false, bare: true }
}

// Read only whole objects in the leading array. Use the real object end for
// ranges and leave any unfinished object (including nested JSON) out of the value.
function readItemPrefix(raw: string, offset: number, format: 'mdx' | 'mdc') {
  const brace = format === 'mdx'
  if (brace ? raw[offset] !== '{' : !['"', "'"].includes(raw[offset])) return
  const array = /\s*\[/y
  array.lastIndex = offset + 1
  if (!array.test(raw)) return
  const item = /\s*\{/y
  const comma = /\s*,/y
  item.lastIndex = array.lastIndex
  let end = 0
  while (item.test(raw)) {
    const next = endOfValue(raw, item.lastIndex - 1)
    if (next < 0) break
    end = next
    comma.lastIndex = next
    if (!comma.test(raw)) break
    item.lastIndex = comma.lastIndex
  }
  if (end) return { end, value: raw.slice(offset + 1, end) + ']', brace, bare: false }
}

function readAttributeValue(state: AttributeState, key: string, offset: number, shape?: Shape) {
  const { raw, format, previewItems } = state
  const complete = readToken(raw, offset, format, Boolean(shape && SCALAR_TYPES.has(shape.type)))
  if (complete) {
    // A bare MDC scalar can still grow from e.g. 1 to 100 on the next append.
    if (previewItems && complete.bare && complete.end === raw.length) return
    return { token: complete, next: complete.end }
  }
  if (previewItems !== key) return
  const token = readItemPrefix(raw, offset, format)
  if (token) return { token, next: raw.length }
}

export function isPlainColonText(colon: boolean, value: string, shape?: Shape): boolean {
  if (!colon || !shape) return false
  return matches(shape, value) && !/^\s*(?:["[{]|null\s*$)/.test(value)
}

export function parseValue(format: 'mdx' | 'mdc', colon: boolean, token: { value: string; brace: boolean; bare: boolean }, shape?: Shape) {
  // An MDC colon is sometimes missing on data or added to plain text.
  // Leave explicit JSON strings and null alone.
  const inferred = format === 'mdc' && !colon && Boolean(shape && JSON_INFER_TYPES.has(shape.type))
  const plain = isPlainColonText(colon, token.value, shape)
  const json = token.brace || (colon && !plain) || inferred
  const normalized = shape ? normalizeMath(token.value, json) : token.value
  const parsed: Json = json ? parseLiteral(normalized) : normalized
  return { parsed, syntaxRecovered: token.bare || inferred || plain, mathRecovered: normalized !== token.value }
}

function assignReserved(state: AttributeState, key: string, v: Json, range: RangeInSource) {
  if (key === 'id' || key === 'bind') {
    if (typeof v === 'string' && isKey(v)) state.node[key] = v
    else recordError(state, key, range, 'INVALID_PROP', `${key} must be a single-segment key`)
    return
  }
  if (key === 'action') {
    if (typeof v === 'string' && v.split('.').length === 2 && v.split('.').every(isKey)) state.node.action = v
    else recordError(state, key, range, 'INVALID_ACTION', 'Action must use <id>.<action> format')
    return
  }
  if (isObject(v)) state.node.args = v as Record<string, Json>
  else recordError(state, key, range, 'INVALID_ACTION', 'Action arguments must be a JSON object')
}

function assignContractProp(
  state: AttributeState,
  key: string,
  decoded: { parsed: Json; syntaxRecovered: boolean; mathRecovered: boolean },
  range: RangeInSource
) {
  if (!Object.hasOwn(state.contract.props, key) || !matches(state.contract.props[key], decoded.parsed)) {
    recordError(state, key, range, 'INVALID_PROP', `Undeclared or invalid property ${key}`)
    return
  }
  state.node.props[key] = decoded.parsed
  if (decoded.syntaxRecovered || decoded.mathRecovered) {
    const kind = decoded.syntaxRecovered ? 'attribute formatting' : 'formula formatting'
    state.diagnostics.push({ code: 'RECOVERED_PROP', stage: 'parse', severity: 'warning', recovery: 'keep', message: `Recovered ${kind} for ${key}`, range })
  }
}

function readAttribute(state: AttributeState, start: number) {
  const { raw, base, format, contract } = state
  const match = /^(:?)([a-zA-Z][\w-]*)\s*=\s*/.exec(raw.slice(start))
  if (state.previewItems && !match && /^(?:\/|:?[\w-]*\s*)$/.test(raw.slice(start))) return raw.length
  if (!match || (format === 'mdx' && match[1])) {
    recordError(state, undefined, { start: base + start, end: base + raw.length }, 'INVALID_ATTRIBUTE', 'Expected static attribute name and value')
    return -1
  }
  const key = state.props.get(match[2]) ?? match[2]
  if (state.previewItems && RESERVED.includes(key)) return -1
  const shape = state.recoverDisplayProps && Object.hasOwn(contract.props, key) ? contract.props[key] : undefined
  const value = readAttributeValue(state, key, start + match[0].length, shape)
  if (value) return { ...value, key, shape, colon: Boolean(match[1]) }
  if (state.previewItems) return raw.length
  recordError(state, key, { start: base + start, end: base + raw.length }, 'INVALID_ATTRIBUTE', 'Incomplete attribute boundary')
  return -1
}

function processAttribute(state: AttributeState, start: number): number {
  const { base, format, fields } = state
  const result = readAttribute(state, start)
  if (typeof result === 'number') return result
  const { key, token, colon, shape, next } = result
  const range = { start: base + start, end: base + token.end }
  const path = RESERVED.includes(key) ? key : `props.${key}`
  if (fields.has(path)) {
    recordError(state, key, range, 'DUPLICATE_PROP', `Duplicate property ${key}`)
    return next
  }
  fields.set(path, range)
  let decoded
  try {
    decoded = parseValue(format, colon, token, shape)
  } catch {
    recordError(state, key, range, 'INVALID_LITERAL', 'Only JSON literals are supported')
    return next
  }
  if (RESERVED.includes(key)) assignReserved(state, key, decoded.parsed, range)
  else assignContractProp(state, key, decoded, range)
  return next
}

export function attributes(input: AttributeInput): boolean {
  const props = new Map<string, string>()
  for (const key of Object.keys(input.contract.props)) {
    props.set(key, key)
    props.set(kebab(key), key)
  }
  const state: AttributeState = { ...input, props, valid: true, disable: false }
  let offset = 0
  while (offset < input.raw.length) {
    offset += /^\s*/.exec(input.raw.slice(offset))![0].length
    if (offset === input.raw.length) break
    const next = processAttribute(state, offset)
    if (next < 0) return false
    offset = next
  }
  if (state.disable) {
    delete state.node.action
    delete state.node.args
  }
  return state.valid
}
