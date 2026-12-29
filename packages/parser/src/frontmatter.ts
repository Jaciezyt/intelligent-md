import { parse as parseYaml } from 'yaml'
import { isJson, isObject, type Diagnostic, type Json, type RangeInSource } from '@intelligent-md/core'

export type FrontmatterResult = {
  frontmatter?: Record<string, Json>
  range?: RangeInSource
  bodyStart: number
  pending?: RangeInSource
  diagnostic?: Diagnostic
}

function unclosedFrontmatter(source: string, final: boolean, maxPendingLength: number): FrontmatterResult {
  if (final) return { bodyStart: 0 }
  if (source.length > maxPendingLength) {
    return {
      bodyStart: 0,
      diagnostic: {
        code: 'PENDING_LIMIT',
        stage: 'parse',
        severity: 'error',
        recovery: 'text',
        range: { start: 0, end: source.length },
        message: 'Pending frontmatter exceeds limit; showing raw text'
      }
    }
  }
  return { bodyStart: source.length, pending: { start: 0, end: source.length } }
}

function parseFrontmatterBlock(raw: string, end: number): FrontmatterResult {
  const range = { start: 0, end }
  try {
    const parsed: unknown = parseYaml(raw, { schema: 'core' })
    const normalized = parsed === null || parsed === undefined ? {} : parsed
    if (isObject(normalized) && isJson(normalized)) {
      return { frontmatter: normalized as Record<string, Json>, range, bodyStart: end }
    }
  } catch { /* Fall through to diagnostic. */ }
  return {
    bodyStart: 0,
    diagnostic: {
      code: 'INVALID_FRONTMATTER',
      stage: 'parse',
      severity: 'warning',
      recovery: 'text',
      range,
      message: 'Invalid YAML frontmatter; rendering as plain text'
    }
  }
}

export function extractFrontmatter(
  source: string,
  final: boolean,
  maxPendingLength: number
): FrontmatterResult {
  if (!source.startsWith('-')) return { bodyStart: 0 }
  if (!final && /^-{1,3}[ \t]*$/.test(source)) {
    return { bodyStart: source.length, pending: { start: 0, end: source.length } }
  }
  const open = /^---[ \t]*(?:\r\n|\n|\r)/.exec(source)
  if (!open) return { bodyStart: 0 }
  const afterOpen = open[0].length
  if (afterOpen === source.length) return unclosedFrontmatter(source, final, maxPendingLength)
  // Immediate blank line after `---` is a thematic break, not YAML frontmatter.
  if (/^[ \t]*(?:\r\n|\n|\r)/.test(source.slice(afterOpen))) return { bodyStart: 0 }
  const closer = /^---[ \t]*(?:\r\n|\n|\r|$)/gm
  closer.lastIndex = afterOpen
  const close = closer.exec(source)
  if (!close) return unclosedFrontmatter(source, final, maxPendingLength)
  return parseFrontmatterBlock(source.slice(afterOpen, close.index), close.index + close[0].length)
}
