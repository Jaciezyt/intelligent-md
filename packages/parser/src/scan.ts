import type { RangeInSource } from '@intelligent-md/core'
import { endOfValue } from './attributes.ts'

export type Marker = RangeInSource & {
  kind: 'open' | 'close' | 'single' | 'broken' | 'heading' | 'fence' | 'math' | 'unfinishedMath' | 'unsupported'
  name: string;
  level: number;
  raw: string;
  base: number;
  pair?: number;
  unsupported?: RangeInSource
}

type LineInfo = { start: number; end: number; text: string; blank: boolean }

function createMarker(start: number, end: number): Marker {
  return { start, end, kind: 'broken', name: '', level: 0, raw: '', base: start }
}

function scanRawHtml(source: string, start: number, text: string): number | undefined {
  const html = /^ {0,3}<(script|style|textarea|pre)(?:\s|>)/i.exec(text)
  if (!html && !/^ {0,3}<!--/.test(text)) return undefined
  const terminator = html ? new RegExp(`</${html[1]}>`, 'ig') : /-->/g
  terminator.lastIndex = start
  return terminator.test(source) ? terminator.lastIndex : source.length
}

function findMathBoundary(source: string, end: number, format: 'mdx' | 'mdc', parent?: Marker): number {
  const closer = parent && (format === 'mdx' ? '</' + parent.name + '>' : ':'.repeat(parent.level))
  const boundary = /(?:\r?\n){2}(?=#{1,6}[ \t])|^(<\/[\w.:-]+>|:{2,})[ \t]*$/gm
  boundary.lastIndex = end
  let candidate: RegExpExecArray | null
  while ((candidate = boundary.exec(source))) {
    if (!candidate[1] || candidate[1] === closer) return candidate.index
  }
  return source.length
}

function scanDisplayMath(
  source: string,
  line: LineInfo,
  format: 'mdx' | 'mdc',
  final: boolean,
  parent?: Marker
): { marker: Marker; stop?: boolean } | undefined {
  const display = /^ {0,3}\$\$(?!\$)(.*)$/.exec(line.text)?.[1].trim()
  if (display === undefined) return undefined
  const m = createMarker(line.start, line.end)
  if (!final && line.end === source.length && !display.endsWith('$$')) {
    return { marker: { ...m, kind: 'unfinishedMath' }, stop: true }
  }
  if (display !== '' && !display.endsWith('$$')) return undefined
  if (display) {
    m.kind = 'math'
    m.raw = display.slice(0, -2).trim()
    return { marker: m }
  }
  const terminator = /^ {0,3}\$\$[ \t]*$/gm
  terminator.lastIndex = line.end
  const match = terminator.exec(source)
  if (match) {
    m.kind = 'math'
    m.end = terminator.lastIndex
    m.raw = source.slice(line.end, match.index).trim()
    return { marker: m }
  }
  m.kind = 'unfinishedMath'
  m.end = final ? findMathBoundary(source, line.end, format, parent) : source.length
  return { marker: m }
}

function scanMdxOpenTag(source: string, line: LineInfo, m: Marker, final: boolean) {
  let cursor = m.base
  let protectedUntil = 0
  // Only continue an opening tag onto attribute or terminator lines.
  // A heading, paragraph or new tag cannot supply a missing '>'.
  const continuation = /\s*(?=[A-Za-z][\w-]*[ \t]*=|\/?>)/y
  while (cursor < source.length && source[cursor] !== '>') {
    if (/[\r\n]/.test(source[cursor])) {
      continuation.lastIndex = cursor
      if (!continuation.test(source)) break
      cursor = continuation.lastIndex
      protectedUntil = cursor
    } else if (/["'{]/.test(source[cursor])) {
      cursor = endOfValue(source, cursor)
      if (cursor < 0) {
        return { protectedUntil: final ? line.end : source.length }
      }
      protectedUntil = cursor
    } else cursor++
  }
  if (source[cursor] !== '>') return { protectedUntil }
  m.end = cursor + 1
  protectedUntil = m.end
  const single = source[cursor - 1] === '/'
  m.kind = single ? 'single' : 'open'
  m.raw = source.slice(m.base, cursor - Number(single))
  if (/^[ \t]*(?:\r|\n|$)/.test(source.slice(m.end))) return { protectedUntil }
  const tail = /^[^\r\n]*/.exec(source.slice(m.end))![0]
  const lineEnd = m.end + tail.length
  const closing = `</${m.name}>`
  if (!single && tail.trimEnd().endsWith(closing)) {
    const closeIndex = tail.lastIndexOf(closing)
    const inner = tail.slice(0, closeIndex)
    if (!inner.includes(`<${m.name}`) && !inner.includes(closing)) {
      const close: Marker = { kind: 'close', name: m.name, level: 0, start: m.end + closeIndex, end: lineEnd, raw: '', base: lineEnd }
      return { protectedUntil, inlinePair: close }
    }
  }
  m.kind = 'unsupported'
  m.end = lineEnd
  return { protectedUntil }
}

function scanMdxLine(source: string, line: LineInfo, m: Marker, final: boolean) {
  const close = /^<\/([\w.:-]+)>\s*$/.exec(line.text)
  if (close) {
    m.kind = 'close'
    m.name = close[1]
    return { protectedUntil: 0 }
  }
  const open = /^<([A-Za-z][\w.:-]*)(?=\s|\/|>|$)/.exec(line.text)
  if (!open) return { protectedUntil: 0 }
  m.name = open[1]
  if (/[.:]/.test(m.name)) m.unsupported = { start: line.start, end: line.end }
  m.base = line.start + open[0].length
  return scanMdxOpenTag(source, line, m, final)
}

function scanMdcLine(source: string, line: LineInfo, m: Marker, final: boolean): number {
  const head = /^(:{2,})([A-Za-z][\w-]*)?/.exec(line.text)!
  m.level = head[1].length
  m.name = head[2] ?? ''
  const rest = line.text.slice(head[0].length).trimEnd()
  if (!final && line.end === source.length && !rest && !m.name) {
    m.kind = 'broken'
    return 0
  }
  if (!rest) {
    m.kind = m.name ? 'open' : 'close'
    return 0
  }
  if (!m.name || !rest.startsWith('{')) return 0
  m.base = line.start + head[0].length + 1
  const stop = endOfValue(source, m.base - 1)
  if (stop < 0) return final ? line.end : source.length
  if (/^[ \t]*(?:\r|\n|$)/.test(source.slice(stop))) {
    m.kind = 'open'
    m.end = stop
    m.raw = source.slice(m.base, stop - 1)
  }
  return stop
}

function scanInlineCodeSpan(source: string, line: LineInfo, final: boolean): { protectedUntil?: number; unclosed?: boolean } {
  if (!line.text.includes('`')) return {}
  let width = 0
  for (const run of line.text.matchAll(/`+/g)) {
    if (width === run[0].length) width = 0
    else if (!width && line.text[run.index - 1] !== '\\') width = run[0].length
  }
  if (!width) return {}
  const spans = /`+|(?:\r\n|\n|\r)[ \t]*(?:\r\n|\n|\r)/g
  spans.lastIndex = line.end
  let next: RegExpExecArray | null
  while ((next = spans.exec(source))) {
    if (!next[0].startsWith('`')) break
    if (next[0].length === width) return { protectedUntil: spans.lastIndex }
  }
  // Until a blank line or EOF, a later backtick may turn the next
  // line into inline code. Do not expose provisional tags to views.
  return !final && !next ? { unclosed: true } : {}
}

function isMdcUnsupportedBody(source: string, line: LineInfo, stack: Marker[]): boolean {
  if (!stack.length) return false
  if (/^#[a-zA-Z][\w-]*\s*$/.test(line.text)) return true
  return /^---\s*$/.test(line.text) && !source.slice(stack.at(-1)!.end, line.start).trim()
}

function isMdxTagLine(text: string, isLayout: (name: string) => boolean): boolean {
  if (/^<\/?[A-Z]/.test(text)) return true
  const alias = /^<\/?([a-z][\w-]*)(?=[\s/>]|$)/.exec(text)
  return Boolean(alias && isLayout(alias[1]))
}

function pairMarker(markers: Marker[], stack: Marker[], m: Marker, format: 'mdx' | 'mdc') {
  if (m.kind === 'open') stack.push(m)
  if (m.kind === 'close') {
    const top = stack.at(-1)
    if (top && (format === 'mdx' ? top.name === m.name : top.level === m.level)) {
      top.pair = markers.length
      stack.pop()
    }
  }
  markers.push(m)
}

function isProvisionalTail(text: string, format: 'mdx' | 'mdc'): boolean {
  return format === 'mdx' ? /^<\/?(?:[a-z][\w-]*)?$/.test(text) : text === ':'
}

function isFenceClose(text: string, fence: string): boolean {
  const close = /^ {0,3}(`+|~+)\s*$/.exec(text)?.[1]
  return Boolean(close && close[0] === fence[0] && close.length >= fence.length)
}

function matchFenceOpen(text: string): string | undefined {
  const opener = /^ {0,3}(`{3,}|~{3,})/.exec(text)
  // Only tilde fences allow backticks in the info string. Otherwise let
  // the inline scanner handle spans such as ```x``` without changing state.
  if (opener && (opener[1][0] === '~' || !text.includes('`', opener[0].length))) return opener[1]
  return undefined
}

type ScanContext = {
  source: string
  format: 'mdx' | 'mdc'
  final: boolean
  isLayout: (name: string) => boolean
  markers: Marker[]
  stack: Marker[]
  protectedUntil: number
}

function handleInlineCode(ctx: ScanContext, line: LineInfo, m: Marker): boolean {
  const inline = scanInlineCodeSpan(ctx.source, line, ctx.final)
  if (inline.protectedUntil !== undefined) ctx.protectedUntil = inline.protectedUntil
  if (inline.unclosed) {
    ctx.markers.push({ ...m, kind: 'fence' })
    return true
  }
  return false
}

function classifyTagLine(ctx: ScanContext, line: LineInfo, m: Marker): 'inlinePair' | 'handled' | 'none' {
  const { source, format, final, isLayout, markers } = ctx
  if (line.blank && /^#{1,6}(?:\s|$)/.test(line.text)) {
    m.kind = 'heading'
    return 'handled'
  }
  if (format === 'mdx' && isMdxTagLine(line.text, isLayout)) {
    const mdx = scanMdxLine(source, line, m, final)
    ctx.protectedUntil = Math.max(ctx.protectedUntil, mdx.protectedUntil)
    if (!mdx.inlinePair) return 'handled'
    markers.push(m, mdx.inlinePair)
    m.pair = markers.length - 1
    return 'inlinePair'
  }
  if (format === 'mdc' && line.text.startsWith('::')) {
    ctx.protectedUntil = Math.max(ctx.protectedUntil, scanMdcLine(source, line, m, final))
    return 'handled'
  }
  if (format === 'mdx' && /^(?:import\s|export\s|\{)/.test(line.text)) {
    m.kind = 'unsupported'
    return 'handled'
  }
  return 'none'
}

function scanTagOrInline(ctx: ScanContext, line: LineInfo): boolean {
  const m = createMarker(line.start, line.end)
  if (!ctx.final && line.end === ctx.source.length && isProvisionalTail(line.text, ctx.format)) {
    ctx.markers.push(m)
    return true
  }
  const result = classifyTagLine(ctx, line, m)
  if (result === 'inlinePair') return false
  if (result === 'none') return handleInlineCode(ctx, line, m)
  if (!ctx.final && m.kind === 'unsupported' && m.name && m.end === ctx.source.length) m.kind = 'broken'
  pairMarker(ctx.markers, ctx.stack, m, ctx.format)
  return false
}

function processBodyLine(ctx: ScanContext, line: LineInfo): boolean {
  const htmlEnd = scanRawHtml(ctx.source, line.start, line.text)
  if (htmlEnd !== undefined) {
    ctx.protectedUntil = htmlEnd
    return false
  }
  const math = scanDisplayMath(ctx.source, line, ctx.format, ctx.final, ctx.stack.at(-1))
  if (math) {
    ctx.protectedUntil = math.marker.end
    ctx.markers.push(math.marker)
    return Boolean(math.stop)
  }
  if (ctx.format === 'mdc' && isMdcUnsupportedBody(ctx.source, line, ctx.stack)) {
    ctx.stack.at(-1)!.unsupported ??= { start: line.start, end: line.end }
    return false
  }
  return scanTagOrInline(ctx, line)
}

// Only unindented lines can introduce a component. Keep offsets in the original
// string, including both code units of CRLF. Pair markers before recovery so a
// heading inside a complete container never ends that container early.
export function scan(
  source: string,
  format: 'mdx' | 'mdc',
  final: boolean,
  isLayout: (name: string) => boolean,
  startOffset = 0
): Marker[] {
  const ctx: ScanContext = { source, format, final, isLayout, markers: [], stack: [], protectedUntil: startOffset }
  let fence = ''
  let fenceStart = 0
  let previousBlank = true

  for (const match of source.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    const start = match.index
    if (start < ctx.protectedUntil || start === source.length) continue
    const text = match[0].replace(/[\r\n]+$/, '')
    const line: LineInfo = { start, end: start + text.length, text, blank: previousBlank }
    previousBlank = !text.trim()
    if (fence) {
      if (isFenceClose(text, fence)) fence = ''
      continue
    }
    const openedFence = matchFenceOpen(text)
    if (openedFence) {
      fence = openedFence
      fenceStart = start
      continue
    }
    if (processBodyLine(ctx, line)) break
  }
  if (fence) ctx.markers.push({ start: fenceStart, end: source.length, kind: 'fence', name: '', level: 0, raw: '', base: fenceStart })
  return ctx.markers
}
