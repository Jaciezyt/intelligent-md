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

// Only unindented lines can introduce a component. Keep offsets in the original
// string, including both code units of CRLF. Pair markers before recovery so a
// heading inside a complete container never ends that container early.
export function scan(source: string, format: 'mdx' | 'mdc', final: boolean, isLayout: (name: string) => boolean): Marker[] {
  const markers: Marker[] = []
  const stack: Marker[] = []
  let fence = ''
  let fenceStart = 0
  let previousBlank = true
  let protectedUntil = 0
  for (const line of source.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    const start = line.index
    if (start < protectedUntil || start === source.length) continue
    const text = line[0].replace(/[\r\n]+$/, '')
    const end = start + text.length
    const blank = previousBlank
    previousBlank = !text.trim()
    if (fence) {
      const close = /^ {0,3}(`+|~+)\s*$/.exec(text)?.[1]
      if (close && close[0] === fence[0] && close.length >= fence.length) fence = ''
      continue
    }
    const opener = /^ {0,3}(`{3,}|~{3,})/.exec(text)
    // Only tilde fences allow backticks in the info string. Otherwise let
    // the inline scanner handle spans such as ```x``` without changing state.
    if (opener && (opener[1][0] === '~' || !text.includes('`', opener[0].length))) {
      fence = opener[1]
      fenceStart = start
      continue
    }
    const html = /^ {0,3}<(script|style|textarea|pre)(?:\s|>)/i.exec(text)
    if (html || /^ {0,3}<!--/.test(text)) {
      const terminator = html ? new RegExp(`</${html[1]}>`, 'ig') : /-->/g
      terminator.lastIndex = start
      protectedUntil = terminator.test(source) ? terminator.lastIndex : source.length
      continue
    }
    const m: Marker = { start, end, kind: 'broken', name: '', level: 0, raw: '', base: start }
    // Treat display math as an opaque block before looking for component
    // markers. An unfinished equation must not swallow a later section.
    const display = /^ {0,3}\$\$(?!\$)(.*)$/.exec(text)?.[1].trim()
    if (!final && end === source.length && display !== undefined && !display.endsWith('$$')) {
      markers.push({ ...m, kind: 'unfinishedMath' })
      break
    }
    if (display === '' || display?.endsWith('$$')) {
      if (display) {
        m.kind = 'math'
        m.raw = display.slice(0, -2).trim()
      } else {
        const terminator = /^ {0,3}\$\$[ \t]*$/gm
        terminator.lastIndex = end
        const match = terminator.exec(source)
        if (match) {
          m.kind = 'math'
          m.end = terminator.lastIndex
          m.raw = source.slice(end, match.index).trim()
        } else {
          m.kind = 'unfinishedMath'
          m.end = source.length
          if (final) {
            // Only a real parent closer or an independent heading can
            // delimit the damaged region. A stray closer inside TeX cannot.
            const parent = stack.at(-1)
            const closer = parent && (format === 'mdx' ? '</' + parent.name + '>' : ':'.repeat(parent.level))
            const boundary = /(?:\r?\n){2}(?=#{1,6}[ \t])|^(<\/[\w.:-]+>|:{2,})[ \t]*$/gm
            boundary.lastIndex = end
            let candidate: RegExpExecArray | null
            while ((candidate = boundary.exec(source))) {
              if (!candidate[1] || candidate[1] === closer) {
                m.end = candidate.index
                break
              }
            }
          }
        }
      }
      protectedUntil = m.end
      markers.push(m)
      continue
    }
    if (format === 'mdc' && stack.length && (/^#[a-zA-Z][\w-]*\s*$/.test(text) ||
      (/^---\s*$/.test(text) && !source.slice(stack.at(-1)!.end, start).trim()))) {
      stack.at(-1)!.unsupported ??= { start, end }
      continue
    }
    if (!final && end === source.length && (format === 'mdx' ? /^<\/?(?:[a-z][\w-]*)?$/.test(text) : text === ':')) {
      markers.push(m)
      break
    }
    // Lowercase aliases are limited to registered presentation layouts.
    const alias = format === 'mdx' && /^<\/?([a-z][\w-]*)(?=[\s/>]|$)/.exec(text)
    if (blank && /^#{1,6}(?:\s|$)/.test(text)) m.kind = 'heading'
    else if (format === 'mdx' && (/^<\/?[A-Z]/.test(text) || (alias && isLayout(alias[1])))) {
      const close = /^<\/([\w.:-]+)>\s*$/.exec(text)
      const open = /^<([A-Za-z][\w.:-]*)(?=\s|\/|>|$)/.exec(text)
      if (close) {
        m.kind = 'close'
        m.name = close[1]
      } else if (open) {
        m.name = open[1]
        if (/[.:]/.test(m.name)) m.unsupported = { start, end }
        m.base = start + open[0].length
        let cursor = m.base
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
              protectedUntil = final ? end : source.length
              break
            }
            protectedUntil = cursor
          } else cursor++
        }
        if (cursor >= 0 && source[cursor] === '>') {
          m.end = cursor + 1
          protectedUntil = m.end
          const single = source[cursor - 1] === '/'
          m.kind = single ? 'single' : 'open'
          m.raw = source.slice(m.base, cursor - Number(single))
          if (!/^[ \t]*(?:\r|\n|$)/.test(source.slice(m.end))) {
            const tail = /^[^\r\n]*/.exec(source.slice(m.end))![0]
            const lineEnd = m.end + tail.length
            const closing = `</${m.name}>`
            if (!single && tail.trimEnd().endsWith(closing)) {
              const closeIndex = tail.lastIndexOf(closing)
              const inner = tail.slice(0, closeIndex)
              if (!inner.includes(`<${m.name}`) && !inner.includes(closing)) {
                markers.push(m)
                markers.push({
                  kind: 'close',
                  name: m.name,
                  level: 0,
                  start: m.end + closeIndex,
                  end: lineEnd,
                  raw: '',
                  base: lineEnd
                })
                m.pair = markers.length - 1
                continue
              }
            }
            m.kind = 'unsupported'
            m.end = lineEnd
          }
        }
      }
    } else if (format === 'mdc' && text.startsWith('::')) {
      const head = /^(:{2,})([A-Za-z][\w-]*)?/.exec(text)!
      m.level = head[1].length
      m.name = head[2] ?? ''
      const rest = text.slice(head[0].length).trimEnd()
      if (!final && end === source.length && !rest && !m.name) m.kind = 'broken'
      else if (!rest) m.kind = m.name ? 'open' : 'close'
      else if (m.name && rest.startsWith('{')) {
        m.base = start + head[0].length + 1
        const stop = endOfValue(source, m.base - 1)
        protectedUntil = stop < 0 ? (final ? end : source.length) : stop
        if (stop > 0 && /^[ \t]*(?:\r|\n|$)/.test(source.slice(stop))) {
          m.kind = 'open'
          m.end = stop
          m.raw = source.slice(m.base, stop - 1)
        }
      }
    } else if (format === 'mdx' && /^(?:import\s|export\s|\{)/.test(text)) m.kind = 'unsupported'
    else {
      // A code span may cross a soft newline. Match equal backtick runs only;
      // an unmatched run must not hide the rest of a finished document.
      if (text.includes('`')) {
        let width = 0
        for (const run of text.matchAll(/`+/g)) {
          if (width === run[0].length) width = 0
          else if (!width && text[run.index - 1] !== '\\') width = run[0].length
        }
        if (width) {
          const spans = /`+|(?:\r\n|\n|\r)[ \t]*(?:\r\n|\n|\r)/g
          spans.lastIndex = end
          let next: RegExpExecArray | null
          while ((next = spans.exec(source))) {
            if (!next[0].startsWith('`')) break
            if (next[0].length === width) {
              protectedUntil = spans.lastIndex
              break
            }
          }
          // Until a blank line or EOF, a later backtick may turn the next
          // line into inline code. Do not expose provisional tags to views.
          if (!final && !next) {
            markers.push({ ...m, kind: 'fence' })
            break
          }
        }
      }
      continue
    }
    if (!final && m.kind === 'unsupported' && m.name && m.end === source.length) m.kind = 'broken'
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
  if (fence) markers.push({ start: fenceStart, end: source.length, kind: 'fence', name: '', level: 0, raw: '', base: fenceStart })
  return markers
}
