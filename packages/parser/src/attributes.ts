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
  type RangeInSource
} from '@intelligent-md/core'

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
function normalizeMath(value: string, json: boolean): string {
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

export function attributes(raw: string, base: number, format: 'mdx' | 'mdc', contract: ComponentContract,
  node: ComponentNode, fields: Map<string, RangeInSource>, diagnostics: Diagnostic[], recoverDisplayProps: boolean): boolean {
  const props = new Map<string, string>()
  for (const key of Object.keys(contract.props)) {
    props.set(key, key)
    props.set(kebab(key), key)
  }
  let offset = 0
  let valid = true
  let disable = false
  const reserved = ['id', 'bind', 'action', 'args']
  while (offset < raw.length) {
    offset += /^\s*/.exec(raw.slice(offset))![0].length
    if (offset === raw.length) break
    const start = offset
    const match = /^(:?)([a-zA-Z][\w-]*)\s*=\s*/.exec(raw.slice(start))
    const error = (code: string, end: number, message: string) => {
      let recovery: Diagnostic['recovery'] = 'text'
      if (match && code !== 'INVALID_ATTRIBUTE') {
        const field = props.get(match[2]) ?? match[2]
        const shape = Object.hasOwn(contract.props, field) ? contract.props[field] : undefined
        if (field === 'args' || field === 'action') {
          disable = true
          recovery = 'disable'
          code = 'INVALID_ACTION'
        } else if (shape && !shape.required && shape.default !== undefined && code !== 'DUPLICATE_PROP') {
          node.props[field] = JSON.parse(JSON.stringify(shape.default))
          recovery = 'default'
        } else if (contract.layout && !reserved.includes(field) && (!shape || code === 'DUPLICATE_PROP')) {
          // A typo in a presentation field must not turn a complete subtree into text.
          recovery = 'keep'
        }
      }
      diagnostics.push({ code, message, stage: 'parse', severity: 'error', recovery, range: { start: base + start, end: base + end } })
      if (recovery === 'text') valid = false
    }
    if (!match || (format === 'mdx' && match[1])) {
      error('INVALID_ATTRIBUTE', raw.length, '需要静态属性名和值')
      return false
    }
    const key = props.get(match[2]) ?? match[2]
    offset += match[0].length
    const brace = raw[offset] === '{'
    const shape = recoverDisplayProps && Object.hasOwn(contract.props, key) ? contract.props[key] : undefined
    const scalar = shape && ['number', 'integer', 'boolean'].includes(shape.type)
    const quoted = raw[offset] === '"' || raw[offset] === "'"
    const bare = format === 'mdc' && scalar && !quoted && !brace
    const end = bare ? offset + (/^\S+/.exec(raw.slice(offset))?.[0].length ?? 0) : endOfValue(raw, offset)
    if (end <= offset || !(bare || brace && format === 'mdx' || quoted) || (end < raw.length && !/\s/.test(raw[end]))) {
      error('INVALID_ATTRIBUTE', raw.length, '属性边界不完整')
      return false
    }
    const value = bare ? raw.slice(offset, end) : raw.slice(offset + 1, end - 1)
    offset = end
    const path = reserved.includes(key) ? key : `props.${key}`
    if (fields.has(path)) {
      error('DUPLICATE_PROP', end, `重复属性 ${key}`)
      continue
    }
    fields.set(path, { start: base + start, end: base + end })
    // An MDC colon is sometimes missing on data or added to plain text.
    // Leave explicit JSON strings and null alone.
    const inferred = format === 'mdc' && !match[1] && (scalar || shape?.type === 'array' || shape?.type === 'object')
    const plain = match[1] && shape && matches(shape, value) && !/^\s*(?:["[{]|null\s*$)/.test(value)
    const json = !!(brace || (match[1] && !plain) || inferred)
    const normalized = shape ? normalizeMath(value, json) : value
    let v: Json
    try {
      v = json ? parseLiteral(normalized) : normalized
    } catch {
      error('INVALID_LITERAL', end, '仅支持 JSON 字面量')
      continue
    }
    if (key === 'id' || key === 'bind') {
      if (typeof v === 'string' && isKey(v)) node[key] = v
      else error('INVALID_PROP', end, `${key} 需要单段键`)
    } else if (key === 'action') {
      if (typeof v === 'string' && v.split('.').length === 2 && v.split('.').every(isKey)) node.action = v
      else error('INVALID_ACTION', end, '动作格式应为 ID.动作名')
    } else if (key === 'args') {
      if (isObject(v)) node.args = v as Record<string, Json>
      else error('INVALID_ACTION', end, '动作参数需要对象')
    } else if (!Object.hasOwn(contract.props, key) || !matches(contract.props[key], v)) {
      error('INVALID_PROP', end, `未声明或类型不符的属性 ${key}`)
    } else {
      node.props[key] = v
      const syntax = bare || inferred || plain
      if (syntax || normalized !== value) {
        diagnostics.push({ code: 'RECOVERED_PROP', stage: 'parse', severity: 'warning', recovery: 'keep', message: '已按契约修复 ' + key + ' 的' + (syntax ? '属性格式' : '公式格式'), range: fields.get(path) })
      }
    }
  }
  if (disable) {
    delete node.action
    delete node.args
  }
  return valid
}
