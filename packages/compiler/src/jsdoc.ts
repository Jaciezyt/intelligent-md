import ts from 'typescript'
import type { ComponentContract } from '@intelligent-md/core'
import type { ExtractDiagnostic } from './types.ts'

export type ComponentAnnotations = {
  description?: string
  content?: ComponentContract['content']
}

export type PropAnnotations = {
  ignore: boolean
  integer: boolean
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
}

type TagItem = { name: string; text: string }

function tagText(tag: ts.JSDocTagInfo): string {
  return ts.displayPartsToString(tag.text).trim()
}

function collectSymbolTags(symbol: ts.Symbol, checker: ts.TypeChecker): TagItem[] {
  return symbol.getJsDocTags(checker).map(tag => ({ name: tag.name, text: tagText(tag) }))
}

function parseRawComment(comment: string): { summary?: string; tags: TagItem[] } {
  const cleaned = comment
    .replace(/^\/\*\*/, '')
    .replace(/\*\/$/, '')
    .split(/\r?\n/)
    .map(line => line.replace(/^\s*\*\s?/, ''))
  const summaryLines: string[] = []
  const tags: TagItem[] = []
  let current: TagItem | undefined
  for (const line of cleaned) {
    const match = /^@([a-zA-Z0-9_-]+)(?:\s+(.*))?$/.exec(line.trim())
    if (match) {
      current = { name: match[1], text: (match[2] ?? '').trim() }
      tags.push(current)
    } else if (current) {
      if (line.trim()) current.text = current.text ? `${current.text} ${line.trim()}` : line.trim()
    } else {
      summaryLines.push(line)
    }
  }
  const summary = summaryLines.join('\n').trim() || undefined
  return { summary, tags }
}

function addInvalidAnnotation(
  diagnostics: ExtractDiagnostic[],
  meta: { file: string; component: string; field?: string },
  tag: string,
  expected: string
) {
  diagnostics.push({
    code: 'INVALID_ANNOTATION',
    level: 'warning',
    component: meta.component,
    field: meta.field,
    file: meta.file,
    message: `Invalid @${tag} annotation; expected ${expected}.`
  })
}

export function parseComponentTags(
  summary: string | undefined,
  tags: readonly TagItem[],
  meta: { file: string; component: string },
  diagnostics: ExtractDiagnostic[]
): ComponentAnnotations {
  const result: ComponentAnnotations = {}
  if (summary) result.description = summary
  for (const tag of tags) {
    if (tag.name !== 'imd-content') continue
    if (tag.text === 'none' || tag.text === 'inline' || tag.text === 'blocks') {
      result.content = tag.text
    } else {
      addInvalidAnnotation(diagnostics, meta, 'imd-content', "'none' | 'inline' | 'blocks'")
    }
  }
  return result
}

export function readComponentAnnotationsFromSymbol(
  symbol: ts.Symbol | undefined,
  checker: ts.TypeChecker,
  meta: { file: string; component: string },
  diagnostics: ExtractDiagnostic[]
): ComponentAnnotations {
  if (!symbol) return {}
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
  const summary = ts.displayPartsToString(target.getDocumentationComment(checker)).trim() || undefined
  const tags = collectSymbolTags(target, checker)
  return parseComponentTags(summary, tags, meta, diagnostics)
}

export function readComponentAnnotationsFromComment(
  rawComment: string | undefined,
  meta: { file: string; component: string },
  diagnostics: ExtractDiagnostic[]
): ComponentAnnotations {
  if (!rawComment) return {}
  const { summary, tags } = parseRawComment(rawComment)
  return parseComponentTags(summary, tags, meta, diagnostics)
}

function parseFinite(raw: string): number | undefined {
  if (!raw) return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

function parseLength(raw: string): number | undefined {
  const value = parseFinite(raw)
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export function readPropAnnotations(
  symbol: ts.Symbol,
  checker: ts.TypeChecker,
  meta: { file: string; component: string; field: string },
  diagnostics: ExtractDiagnostic[]
): PropAnnotations {
  const result: PropAnnotations = { ignore: false, integer: false }
  for (const tag of collectSymbolTags(symbol, checker)) {
    switch (tag.name) {
      case 'imd-ignore':
        result.ignore = true
        break
      case 'imd-integer':
        result.integer = true
        break
      case 'imd-min': {
        const value = parseFinite(tag.text)
        if (value === undefined) addInvalidAnnotation(diagnostics, meta, 'imd-min', 'a finite number')
        else result.min = value
        break
      }
      case 'imd-max': {
        const value = parseFinite(tag.text)
        if (value === undefined) addInvalidAnnotation(diagnostics, meta, 'imd-max', 'a finite number')
        else result.max = value
        break
      }
      case 'imd-min-length': {
        const value = parseLength(tag.text)
        if (value === undefined) addInvalidAnnotation(diagnostics, meta, 'imd-min-length', 'a non-negative integer')
        else result.minLength = value
        break
      }
      case 'imd-max-length': {
        const value = parseLength(tag.text)
        if (value === undefined) addInvalidAnnotation(diagnostics, meta, 'imd-max-length', 'a non-negative integer')
        else result.maxLength = value
        break
      }
    }
  }
  return result
}

export function getLeadingJsDocComment(sourceText: string, pos: number): string | undefined {
  const ranges = ts.getLeadingCommentRanges(sourceText, pos)
  if (!ranges) return undefined
  for (let i = ranges.length - 1; i >= 0; i--) {
    const raw = sourceText.slice(ranges[i].pos, ranges[i].end)
    if (raw.startsWith('/**')) return raw
  }
  return undefined
}
