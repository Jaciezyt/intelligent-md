import type {
  CalloutKind,
  CalloutNode,
  DocNode,
  RangeInSource,
  ResolvedDialects
} from '@intelligent-md/core'

type DialectEntry = { kind: CalloutKind; github?: boolean; defaultFold?: 'collapsed' }

const CALLOUT_ALIASES: Record<string, DialectEntry> = {
  note: { kind: 'note', github: true },
  seealso: { kind: 'note' },
  details: { kind: 'note', defaultFold: 'collapsed' },
  abstract: { kind: 'abstract' },
  summary: { kind: 'abstract' },
  tldr: { kind: 'abstract' },
  info: { kind: 'info' },
  todo: { kind: 'todo' },
  task: { kind: 'todo' },
  tip: { kind: 'tip', github: true },
  hint: { kind: 'tip' },
  important: { kind: 'important', github: true },
  flame: { kind: 'important' },
  success: { kind: 'success' },
  check: { kind: 'success' },
  done: { kind: 'success' },
  question: { kind: 'question' },
  help: { kind: 'question' },
  faq: { kind: 'question' },
  warning: { kind: 'warning', github: true },
  attention: { kind: 'warning' },
  warn: { kind: 'warning' },
  caution: { kind: 'caution', github: true },
  failure: { kind: 'failure' },
  fail: { kind: 'failure' },
  missing: { kind: 'failure' },
  danger: { kind: 'danger' },
  error: { kind: 'danger' },
  alert: { kind: 'danger' },
  bug: { kind: 'bug' },
  example: { kind: 'example' },
  demo: { kind: 'example' },
  quote: { kind: 'quote' },
  cite: { kind: 'quote' },
  说明: { kind: 'note' },
  提示: { kind: 'tip' },
  重要: { kind: 'important' },
  警告: { kind: 'warning' },
  注意: { kind: 'caution' },
  危险: { kind: 'danger' }
}

export function lookupCalloutAlias(raw: string): DialectEntry | undefined {
  return CALLOUT_ALIASES[raw.trim().toLowerCase()]
}

type LineSpan = { text: string; start: number; end: number }

function scanLines(source: string, start: number, end: number): LineSpan[] {
  const out: LineSpan[] = []
  let pos = start
  while (pos < end) {
    let nl = source.indexOf('\n', pos)
    if (nl === -1 || nl >= end) nl = end
    const lineEnd = nl > pos && source[nl - 1] === '\r' ? nl - 1 : nl
    out.push({ text: source.slice(pos, lineEnd), start: pos, end: lineEnd })
    pos = nl < end ? nl + 1 : end
  }
  return out
}

function toggleFence(line: string, fence: string | null): string | null | undefined {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line)
  if (!match) return undefined
  const marker = match[1]
  if (!fence) return marker
  if (marker[0] === fence[0] && marker.length >= fence.length && /^ {0,3}(`{3,}|~{3,})\s*$/.test(line)) {
    return null
  }
  return undefined
}

type BlockParsers = {
  parseRaw: (start: number, end: number) => DocNode[]
  parseDetached: (text: string, range: RangeInSource) => DocNode[]
  locations: Map<DocNode, RangeInSource>
  format: 'mdx' | 'mdc'
  dialects: ResolvedDialects
}

function matchContainerBlock(
  lines: readonly LineSpan[],
  startIdx: number,
  parsers: BlockParsers
): { node: CalloutNode; nextIdx: number } | null {
  if (!parsers.dialects.containers || parsers.format !== 'mdx') return null
  const open = /^:::\s*([a-zA-Z]+)(?:\s+(.*))?$/.exec(lines[startIdx].text)
  if (!open) return null
  const entry = lookupCalloutAlias(open[1])
  if (!entry) return null
  let innerFence: string | null = null
  for (let j = startIdx + 1; j < lines.length; j++) {
    const toggled = toggleFence(lines[j].text, innerFence)
    if (toggled !== undefined) {
      innerFence = toggled
      continue
    }
    if (!innerFence && /^:::\s*$/.test(lines[j].text)) {
      const range = { start: lines[startIdx].start, end: lines[j].end }
      const bodyStart = startIdx + 1 < j ? lines[startIdx + 1].start : lines[j].start
      const bodyEnd = startIdx + 1 < j ? lines[j - 1].end : lines[j].start
      const title = (open[2] ?? '').trim()
      const children = bodyEnd > bodyStart ? parsers.parseRaw(bodyStart, bodyEnd) : []
      const titleNodes = title ? extractInlineTitle(parsers, title, lines[startIdx]) : undefined
      const node: CalloutNode = {
        type: 'callout',
        kind: entry.kind,
        dialect: 'container',
        ...(title ? { title } : {}),
        ...(titleNodes ? { titleNodes } : {}),
        ...(entry.defaultFold ? { foldable: entry.defaultFold } : {}),
        children
      }
      parsers.locations.set(node, range)
      return { node, nextIdx: j + 1 }
    }
  }
  return null
}

function matchMkdocsBlock(
  lines: readonly LineSpan[],
  startIdx: number,
  parsers: BlockParsers
): { node: CalloutNode; nextIdx: number } | null {
  if (!parsers.dialects.mkdocs) return null
  const open = /^(!!!|\?\?\?\+?)\s+([a-zA-Z]+)(?:\s+"([^"]*)")?\s*$/.exec(lines[startIdx].text)
  if (!open) return null
  const entry = lookupCalloutAlias(open[2])
  if (!entry) return null
  const bodyLines: string[] = []
  let j = startIdx + 1
  while (j < lines.length) {
    const line = lines[j].text
    if (line.startsWith('    ')) {
      bodyLines.push(line.slice(4))
      j++
    } else if (line.startsWith('\t')) {
      bodyLines.push(line.slice(1))
      j++
    } else if (line.trim() === '' && j + 1 < lines.length && (lines[j + 1].text.startsWith('    ') || lines[j + 1].text.startsWith('\t'))) {
      bodyLines.push('')
      j++
    } else {
      break
    }
  }
  const range = { start: lines[startIdx].start, end: lines[j - 1].end }
  const marker = open[1]
  const foldable = marker === '???' ? 'collapsed' : marker === '???+' ? 'expanded' : entry.defaultFold
  const title = (open[3] ?? '').trim()
  const children = bodyLines.length ? parsers.parseDetached(bodyLines.join('\n'), range) : []
  const titleNodes = title ? extractInlineTitle(parsers, title, lines[startIdx]) : undefined
  const node: CalloutNode = {
    type: 'callout',
    kind: entry.kind,
    dialect: 'mkdocs',
    ...(title ? { title } : {}),
    ...(titleNodes ? { titleNodes } : {}),
    ...(foldable ? { foldable } : {}),
    children
  }
  parsers.locations.set(node, range)
  return { node, nextIdx: j }
}

function extractInlineTitle(parsers: BlockParsers, title: string, range: RangeInSource): DocNode[] | undefined {
  const parsed = parsers.parseDetached(title, range)
  if (parsed.length === 1 && parsed[0].type === 'paragraph') return parsed[0].children
  return undefined
}

export function parseSliceWithBlockDialects(
  source: string,
  start: number,
  end: number,
  parsers: BlockParsers
): DocNode[] {
  const needsBlockScan = (parsers.dialects.containers && parsers.format === 'mdx') || parsers.dialects.mkdocs
  if (!needsBlockScan) return parsers.parseRaw(start, end)
  const lines = scanLines(source, start, end)
  const out: DocNode[] = []
  let fence: string | null = null
  let segStart = start
  let i = 0

  while (i < lines.length) {
    const toggled = toggleFence(lines[i].text, fence)
    if (toggled !== undefined) {
      fence = toggled
      i++
      continue
    }
    if (!fence) {
      const matched = matchContainerBlock(lines, i, parsers) ?? matchMkdocsBlock(lines, i, parsers)
      if (matched) {
        const segEnd = lines[i].start
        if (segEnd > segStart) out.push(...parsers.parseRaw(segStart, segEnd))
        out.push(matched.node)
        i = matched.nextIdx
        segStart = i < lines.length ? lines[i].start : end
        continue
      }
    }
    i++
  }

  if (end > segStart) out.push(...parsers.parseRaw(segStart, end))
  return out
}

function nodePlainText(nodes: readonly DocNode[]): string {
  return nodes.map(node => {
    if ('value' in node) return node.value
    if ('children' in node) return nodePlainText(node.children)
    return ''
  }).join('')
}

function splitFirstLineNodes(nodes: readonly DocNode[], locations: Map<DocNode, RangeInSource>): {
  head: DocNode[]
  tail: DocNode[]
} {
  const head: DocNode[] = []
  const tail: DocNode[] = []
  let broken = false
  for (const node of nodes) {
    if (broken) {
      tail.push(node)
      continue
    }
    if (node.type === 'break') {
      broken = true
      continue
    }
    if (node.type === 'text') {
      const nl = node.value.indexOf('\n')
      if (nl >= 0) {
        const range = locations.get(node)
        const before = node.value.slice(0, nl)
        const after = node.value.slice(nl + 1)
        if (before) {
          const headNode: DocNode = { type: 'text', value: before }
          if (range) locations.set(headNode, { start: range.start, end: range.start + before.length })
          head.push(headNode)
        }
        if (after) {
          const tailNode: DocNode = { type: 'text', value: after }
          if (range) locations.set(tailNode, { start: range.start + nl + 1, end: range.end })
          tail.push(tailNode)
        }
        broken = true
        continue
      }
    }
    head.push(node)
  }
  return { head, tail }
}

function makeParagraph(children: DocNode[], locations: Map<DocNode, RangeInSource>, fallback: RangeInSource): DocNode {
  const node: DocNode = { type: 'paragraph', children }
  const first = locations.get(children[0])
  const last = locations.get(children[children.length - 1])
  locations.set(node, first && last ? { start: first.start, end: last.end } : fallback)
  return node
}

function convertBracketCallout(
  node: Extract<DocNode, { type: 'blockquote' }>,
  dialects: ResolvedDialects,
  locations: Map<DocNode, RangeInSource>
): CalloutNode | null {
  if (!dialects.githubAlerts && !dialects.obsidianCallouts) return null
  const [firstBlock, ...restBlocks] = node.children
  if (!firstBlock || firstBlock.type !== 'paragraph' || firstBlock.children.length === 0) return null
  const [firstInline, ...otherInlines] = firstBlock.children
  if (firstInline.type !== 'text') return null
  const match = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?(?:\n([\s\S]*))?$/.exec(firstInline.value)
  if (!match) return null
  const entry = lookupCalloutAlias(match[1])
  if (!entry) return null
  const foldMark = match[2]
  if (!dialects.obsidianCallouts && (!entry.github || foldMark)) return null
  const foldable = foldMark === '+'
    ? 'expanded'
    : foldMark === '-'
      ? 'collapsed'
      : (dialects.obsidianCallouts ? entry.defaultFold : undefined)
  const quoteRange = locations.get(node) ?? { start: 0, end: 0 }
  const inlineRange = locations.get(firstInline) ?? quoteRange
  const titleChunk = match[3] ?? ''
  const afterNewline = match[4]
  let head: DocNode[]
  let tail: DocNode[]
  if (afterNewline !== undefined) {
    head = []
    if (titleChunk) {
      const titleNode: DocNode = { type: 'text', value: titleChunk }
      locations.set(titleNode, inlineRange)
      head.push(titleNode)
    }
    tail = []
    if (afterNewline) {
      const tailNode: DocNode = { type: 'text', value: afterNewline }
      locations.set(tailNode, inlineRange)
      tail.push(tailNode)
    }
    tail.push(...otherInlines)
  } else {
    const rebuilt: DocNode[] = []
    if (titleChunk) {
      const titleNode: DocNode = { type: 'text', value: titleChunk }
      locations.set(titleNode, inlineRange)
      rebuilt.push(titleNode)
    }
    rebuilt.push(...otherInlines)
    const split = splitFirstLineNodes(rebuilt, locations)
    head = split.head
    tail = split.tail
  }
  const cleanHead = head.filter(item => !(item.type === 'text' && item.value.trim() === ''))
  const title = nodePlainText(cleanHead).trim()
  const children: DocNode[] = []
  if (tail.length > 0) children.push(makeParagraph(tail, locations, quoteRange))
  children.push(...restBlocks)
  const dialect = entry.github && !foldable && !dialects.obsidianCallouts ? 'github' : (entry.github && !foldable ? 'github' : 'obsidian')
  const callout: CalloutNode = {
    type: 'callout',
    kind: entry.kind,
    dialect,
    ...(title ? { title, titleNodes: cleanHead } : {}),
    ...(foldable ? { foldable } : {}),
    children
  }
  locations.set(callout, quoteRange)
  return callout
}

function convertBoldCallout(
  node: Extract<DocNode, { type: 'blockquote' }>,
  dialects: ResolvedDialects,
  locations: Map<DocNode, RangeInSource>
): CalloutNode | null {
  if (!dialects.boldCallouts) return null
  const [firstBlock, ...restBlocks] = node.children
  if (!firstBlock || firstBlock.type !== 'paragraph' || firstBlock.children.length === 0) return null
  const [firstInline, ...otherInlines] = firstBlock.children
  if (firstInline.type !== 'strong') return null
  const rawLabel = nodePlainText(firstInline.children).trim()
  const labelMatch = /^([a-zA-Z\u4e00-\u9fff]+)[：:]?$/.exec(rawLabel)
  if (!labelMatch) return null
  const entry = lookupCalloutAlias(labelMatch[1])
  if (!entry) return null
  const hadColon = /[：:]$/.test(rawLabel)
  const next = otherInlines[0]
  if (!hadColon && !(next?.type === 'text' && /^[：:]/.test(next.value.trimStart()))) return null
  const quoteRange = locations.get(node) ?? { start: 0, end: 0 }
  const cleaned = [...otherInlines]
  if (cleaned[0]?.type === 'text') {
    const oldRange = locations.get(cleaned[0]) ?? quoteRange
    const nextValue = hadColon ? cleaned[0].value.replace(/^\s+/, '') : cleaned[0].value.replace(/^\s*[：:]\s*/, '')
    if (nextValue) {
      const textNode: DocNode = { type: 'text', value: nextValue }
      locations.set(textNode, oldRange)
      cleaned[0] = textNode
    } else {
      cleaned.shift()
    }
  }
  const children: DocNode[] = []
  if (cleaned.length > 0) children.push(makeParagraph(cleaned, locations, quoteRange))
  children.push(...restBlocks)
  const callout: CalloutNode = {
    type: 'callout',
    kind: entry.kind,
    dialect: 'bold',
    children
  }
  locations.set(callout, quoteRange)
  return callout
}

function splitInlineDialects(
  node: Extract<DocNode, { type: 'text' }>,
  dialects: ResolvedDialects,
  locations: Map<DocNode, RangeInSource>
): DocNode[] {
  const parts: string[] = []
  if (dialects.kbd) parts.push('<kbd>([^<\\n]+)<\\/kbd>')
  if (dialects.mark) parts.push('<mark>([^<\\n]+)<\\/mark>|==([^=\\n]+)==')
  if (parts.length === 0) return [node]
  const re = new RegExp(parts.join('|'), 'gi')
  if (!re.test(node.value)) return [node]
  re.lastIndex = 0
  const baseRange = locations.get(node) ?? { start: 0, end: node.value.length }
  const out: DocNode[] = []
  let last = 0
  for (const match of node.value.matchAll(re)) {
    const at = match.index ?? 0
    if (at > last) {
      const plain: DocNode = { type: 'text', value: node.value.slice(last, at) }
      locations.set(plain, { start: baseRange.start + last, end: baseRange.start + at })
      out.push(plain)
    }
    const raw = match[0]
    const span = { start: baseRange.start + at, end: baseRange.start + at + raw.length }
    if (/^<kbd>/i.test(raw)) {
      const kbdValue = raw.slice(5, -6)
      const kbdNode: DocNode = { type: 'kbd', value: kbdValue }
      locations.set(kbdNode, span)
      out.push(kbdNode)
    } else {
      const inner = /^<mark>/i.test(raw) ? raw.slice(6, -7) : raw.slice(2, -2)
      const innerText: DocNode = { type: 'text', value: inner }
      locations.set(innerText, span)
      const markNode: DocNode = { type: 'mark', children: [innerText] }
      locations.set(markNode, span)
      out.push(markNode)
    }
    last = at + raw.length
  }
  if (last < node.value.length) {
    const tail: DocNode = { type: 'text', value: node.value.slice(last) }
    locations.set(tail, { start: baseRange.start + last, end: baseRange.end })
    out.push(tail)
  }
  return out
}

function coalesceAdjacentText(nodes: DocNode[], locations: Map<DocNode, RangeInSource>): DocNode[] {
  const out: DocNode[] = []
  for (const node of nodes) {
    const prev = out[out.length - 1]
    if (node.type === 'text' && prev?.type === 'text') {
      const merged: DocNode = { type: 'text', value: prev.value + node.value }
      const r1 = locations.get(prev)
      const r2 = locations.get(node)
      if (r1 && r2) locations.set(merged, { start: r1.start, end: r2.end })
      out[out.length - 1] = merged
      continue
    }
    out.push(node)
  }
  return out
}

export function applyAstDialects(
  nodes: DocNode[],
  dialects: ResolvedDialects,
  locations: Map<DocNode, RangeInSource>
): DocNode[] {
  const needsCallout = dialects.githubAlerts || dialects.obsidianCallouts || dialects.boldCallouts
  const needsInline = dialects.kbd || dialects.mark
  if (!needsCallout && !needsInline) return nodes

  const list = needsInline ? coalesceAdjacentText(nodes, locations) : nodes
  const out: DocNode[] = []
  for (const rawNode of list) {
    let node: DocNode = rawNode
    if (node.type === 'text' && needsInline) {
      out.push(...splitInlineDialects(node, dialects, locations))
      continue
    }
    if (node.type === 'blockquote' && needsCallout) {
      const callout = convertBracketCallout(node, dialects, locations) ?? convertBoldCallout(node, dialects, locations)
      if (callout) node = callout
    }
    if (node.type === 'callout') {
      if (node.titleNodes && needsInline) {
        node.titleNodes = applyAstDialects(node.titleNodes, dialects, locations)
      }
      node.children = applyAstDialects(node.children, dialects, locations)
    } else if ('children' in node && node.type !== 'component') {
      node.children = applyAstDialects(node.children, dialects, locations) as never
    }
    out.push(node)
  }
  return out
}
