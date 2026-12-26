import { isKey, isObject, kebab, matches, parseLiteral } from '@intelligent-md/core'
import type { ComponentContract, ComponentNode, Diagnostic, Json, RangeInSource } from '@intelligent-md/core'

// Scan quoted delimiters and nested braces without interpreting their contents.
export function endOfValue(text: string, start: number): number {
  let depth = 0, quote = ''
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

export function attributes(raw: string, base: number, format: 'mdx' | 'mdc', contract: ComponentContract,
  node: ComponentNode, fields: Map<string, RangeInSource>, diagnostics: Diagnostic[]): boolean {
  const props = new Map<string, string>()
  for (const key of Object.keys(contract.props)) {
    props.set(key, key)
    props.set(kebab(key), key)
  }
  let offset = 0, valid = true, disable = false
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
    const end = endOfValue(raw, offset)
    if (end < 0 || !(brace && format === 'mdx' || /['"]/.test(raw[offset])) || (end < raw.length && !/\s/.test(raw[end]))) {
      error('INVALID_ATTRIBUTE', raw.length, '属性边界不完整')
      return false
    }
    const value = raw.slice(offset + 1, end - 1)
    offset = end
    const path = reserved.includes(key) ? key : `props.${key}`
    if (fields.has(path)) {
      error('DUPLICATE_PROP', end, `重复属性 ${key}`)
      continue
    }
    fields.set(path, { start: base + start, end: base + end })
    let v: Json
    try { v = brace || match[1] ? parseLiteral(value) : value }
    catch { error('INVALID_LITERAL', end, '仅支持 JSON 字面量'); continue }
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
    } else node.props[key] = v
  }
  if (disable) { delete node.action; delete node.args }
  return valid
}
