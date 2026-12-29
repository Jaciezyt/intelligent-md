import ts from 'typescript'
import type { Json } from '@intelligent-md/core'

export type SfcBlock = {
  tag: 'script' | 'template'
  attrs: Record<string, string | true>
  content: string
  start: number
}

export type SfcRuntimeProp = {
  typeNames: string[]
  required?: boolean
  defaultValue?: Json
}

export function propertyNameText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text
  return undefined
}

function parseTagAttrs(raw: string): Record<string, string | true> {
  const attrs: Record<string, string | true> = {}
  const pattern = /([:@A-Za-z_][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(raw)) !== null) {
    attrs[match[1]] = match[2] ?? match[3] ?? match[4] ?? true
  }
  return attrs
}

function findTagEnd(source: string, from: number): number {
  let quote = ''
  for (let i = from; i < source.length; i++) {
    const ch = source[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function findTemplateClose(source: string, start: number): number {
  let depth = 1
  let i = start
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      i = end === -1 ? source.length : end + 3
      continue
    }
    if (source[i] !== '<') {
      i++
      continue
    }
    const end = findTagEnd(source, i + 1)
    if (end === -1) return -1
    const tag = source.slice(i + 1, end).trim()
    if (/^\/template\b/i.test(tag)) {
      depth--
      if (depth === 0) return i
    } else if (/^template(?:\s|$|\/)/i.test(tag) && !tag.endsWith('/')) {
      depth++
    }
    i = end + 1
  }
  return -1
}

export function extractTopLevelBlocks(source: string): SfcBlock[] {
  const blocks: SfcBlock[] = []
  let i = 0
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      i = end === -1 ? source.length : end + 3
      continue
    }
    if (source[i] !== '<') {
      i++
      continue
    }
    const end = findTagEnd(source, i + 1)
    if (end === -1) break
    const header = source.slice(i + 1, end)
    const match = /^(script|template)(?=\s|$|\/)/i.exec(header)
    if (!match) {
      i = end + 1
      continue
    }
    const tag = match[1].toLowerCase() as 'script' | 'template'
    const selfClosing = header.trimEnd().endsWith('/')
    const attrs = parseTagAttrs(selfClosing ? header.slice(match[1].length, -1) : header.slice(match[1].length))
    if (selfClosing) {
      blocks.push({ tag, attrs, content: '', start: end + 1 })
      i = end + 1
      continue
    }
    const contentStart = end + 1
    const closeIdx = tag === 'template'
      ? findTemplateClose(source, contentStart)
      : source.toLowerCase().indexOf('</script', contentStart)
    if (closeIdx === -1) break
    const closeEnd = findTagEnd(source, closeIdx + 2)
    blocks.push({ tag, attrs, content: source.slice(contentStart, closeIdx), start: contentStart })
    i = closeEnd === -1 ? source.length : closeEnd + 1
  }
  return blocks
}

export function scanTemplateSlots(template: string) {
  let hasDefaultSlot = false
  let hasDynamicSlot = false
  const named = new Set<string>()
  let i = 0
  while (i < template.length) {
    if (template.startsWith('<!--', i)) {
      const end = template.indexOf('-->', i + 4)
      i = end === -1 ? template.length : end + 3
      continue
    }
    if (template[i] !== '<') {
      i++
      continue
    }
    const end = findTagEnd(template, i + 1)
    if (end === -1) break
    const header = template.slice(i + 1, end)
    if (/^slot(?=\s|$|\/)/i.test(header)) {
      const attrs = parseTagAttrs(header.slice(4).replace(/\/$/, ''))
      if (Object.hasOwn(attrs, ':name') || Object.hasOwn(attrs, 'v-bind:name')) {
        hasDynamicSlot = true
      } else if (typeof attrs.name === 'string' && attrs.name !== '' && attrs.name !== 'default') {
        named.add(attrs.name)
      } else {
        hasDefaultSlot = true
      }
    }
    i = end + 1
  }
  return { hasDefaultSlot, namedSlots: [...named], hasDynamicSlot }
}

function extractArrayLiteral(expr: ts.ArrayLiteralExpression): Json[] | undefined {
  const out: Json[] = []
  for (const el of expr.elements) {
    if (ts.isSpreadElement(el)) return undefined
    const val = extractJsonLiteral(el)
    if (val === undefined) return undefined
    out.push(val)
  }
  return out
}

function extractObjectLiteral(expr: ts.ObjectLiteralExpression): Record<string, Json> | undefined {
  const out: Record<string, Json> = {}
  for (const prop of expr.properties) {
    if (!ts.isPropertyAssignment(prop)) return undefined
    const key = propertyNameText(prop.name)
    if (!key) return undefined
    const val = extractJsonLiteral(prop.initializer)
    if (val === undefined) return undefined
    out[key] = val
  }
  return out
}

function extractPrimitiveLiteral(expr: ts.Expression): Json | undefined {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
  if (ts.isNumericLiteral(expr)) return Number.isFinite(Number(expr.text)) ? Number(expr.text) : undefined
  if (ts.isPrefixUnaryExpression(expr) && expr.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(expr.operand)) {
    const num = -Number(expr.operand.text)
    return Number.isFinite(num) ? num : undefined
  }
  if (expr.kind === ts.SyntaxKind.TrueKeyword) return true
  if (expr.kind === ts.SyntaxKind.FalseKeyword) return false
  if (expr.kind === ts.SyntaxKind.NullKeyword) return null
  return undefined
}

export function extractJsonLiteral(expr: ts.Expression): Json | undefined {
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr)) {
    return extractJsonLiteral(expr.expression)
  }
  const primitive = extractPrimitiveLiteral(expr)
  if (primitive !== undefined) return primitive
  if (ts.isArrayLiteralExpression(expr)) return extractArrayLiteral(expr)
  if (ts.isObjectLiteralExpression(expr)) return extractObjectLiteral(expr)
  return undefined
}

export function extractDefaultFromFactory(expr: ts.Expression): Json | undefined {
  const direct = extractJsonLiteral(expr)
  if (direct !== undefined) return direct
  if (ts.isArrowFunction(expr) && !ts.isBlock(expr.body)) return extractJsonLiteral(expr.body)
  return undefined
}

function parseRuntimePropValue(expr: ts.Expression): SfcRuntimeProp {
  if (ts.isIdentifier(expr)) return { typeNames: [expr.text] }
  if (ts.isArrayLiteralExpression(expr)) return { typeNames: expr.elements.filter(ts.isIdentifier).map(id => id.text) }
  if (!ts.isObjectLiteralExpression(expr)) return { typeNames: [] }
  const info: SfcRuntimeProp = { typeNames: [] }
  for (const prop of expr.properties) {
    if (!ts.isPropertyAssignment(prop)) continue
    const key = propertyNameText(prop.name)
    if (key === 'type') {
      if (ts.isIdentifier(prop.initializer)) info.typeNames = [prop.initializer.text]
      else if (ts.isArrayLiteralExpression(prop.initializer)) {
        info.typeNames = prop.initializer.elements.filter(ts.isIdentifier).map(id => id.text)
      }
    } else if (key === 'required' && prop.initializer.kind === ts.SyntaxKind.TrueKeyword) {
      info.required = true
    } else if (key === 'default') {
      const val = extractDefaultFromFactory(prop.initializer)
      if (val !== undefined) info.defaultValue = val
    }
  }
  return info
}

export function parseRuntimePropsArg(arg: ts.Expression): Record<string, SfcRuntimeProp> | undefined {
  if (ts.isArrayLiteralExpression(arg)) {
    const out: Record<string, SfcRuntimeProp> = {}
    for (const el of arg.elements) {
      if (ts.isStringLiteral(el)) out[el.text] = { typeNames: [] }
    }
    return out
  }
  if (!ts.isObjectLiteralExpression(arg)) return undefined
  const out: Record<string, SfcRuntimeProp> = {}
  for (const prop of arg.properties) {
    if (!ts.isPropertyAssignment(prop)) continue
    const key = propertyNameText(prop.name)
    if (key) out[key] = parseRuntimePropValue(prop.initializer)
  }
  return out
}

export function parseRuntimeEmitsArg(arg: ts.Expression): string[] {
  if (ts.isArrayLiteralExpression(arg)) return arg.elements.filter(ts.isStringLiteral).map(el => el.text)
  if (!ts.isObjectLiteralExpression(arg)) return []
  const out: string[] = []
  for (const prop of arg.properties) {
    if ((ts.isPropertyAssignment(prop) || ts.isMethodDeclaration(prop)) && prop.name) {
      const key = propertyNameText(prop.name)
      if (key) out.push(key)
    }
  }
  return out
}

export function collectDefaultsObject(expr: ts.Expression, defaults: Record<string, Json>) {
  if (!ts.isObjectLiteralExpression(expr)) return
  for (const prop of expr.properties) {
    if (!ts.isPropertyAssignment(prop)) continue
    const key = propertyNameText(prop.name)
    if (!key) continue
    const val = extractDefaultFromFactory(prop.initializer)
    if (val !== undefined) defaults[key] = val
  }
}

export function collectDestructureDefaults(name: ts.BindingName, defaults: Record<string, Json>) {
  if (!ts.isObjectBindingPattern(name)) return
  for (const el of name.elements) {
    if (!el.initializer) continue
    let key: string | undefined
    if (el.propertyName) key = propertyNameText(el.propertyName)
    else if (ts.isIdentifier(el.name)) key = el.name.text
    if (!key) continue
    const val = extractJsonLiteral(el.initializer)
    if (val !== undefined) defaults[key] = val
  }
}
