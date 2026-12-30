import { createElement as h, type ReactNode } from 'react'
import {
  CodeBlock,
  type CodeBlockLabels,
  type CodeBlockStatus
} from '@astrafoundry/design/beui/agents/code-block'
import type { AgentCodeLanguage } from '@astrafoundry/design/beui/agents/agent-code'
import { useStreaming } from '@intelligent-md/react'
import { definePreset, type Preset } from '@intelligent-md/runtime'

type CodeBlockData = { code?: unknown; lang?: unknown; meta?: unknown }
export type AstraCodeBlockOptions = {
  labels?: Partial<CodeBlockLabels>
  showLineNumbers?: boolean
  showStatus?: boolean
  maxHeight?: number
  wrap?: boolean
  copyable?: boolean
}

export type ParsedCodeMeta = {
  filename?: string
  highlightLines?: number[]
  wrap?: boolean
  live?: boolean
  stream?: boolean
  showLineNumbers?: boolean
}

// Expand overlapping ranges only once and never beyond the rendered code.
function parseLineRanges(raw: string, lineCount: number): number[] {
  const ranges: [number, number][] = []
  for (const part of raw.split(',')) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim())
    if (!match) continue
    const a = Number(match[1])
    const b = Number(match[2] ?? match[1])
    if (Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
      ranges.push([Math.min(a, b), Math.min(lineCount, Math.max(a, b))])
    }
  }
  const lines: number[] = []
  for (const [start, end] of ranges.sort(([a], [b]) => a - b)) {
    for (let i = Math.max(start, (lines.at(-1) ?? 0) + 1); i <= end; i++) lines.push(i)
  }
  return lines
}

function parseFilename(raw: string) {
  const titleMatch = /(?:^|\s)(?:title|filename)=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(raw)
  const bracketMatch = /(?:^|\s)\[([^\]]+)\](?=\s|$)/.exec(raw)
  return titleMatch?.[1] ?? titleMatch?.[2] ?? titleMatch?.[3] ?? bracketMatch?.[1]
}

export function parseCodeMeta(raw?: unknown, lineCount = 10000): ParsedCodeMeta {
  if (typeof raw !== 'string' || !raw.trim()) return {}
  const result: ParsedCodeMeta = {}
  const filename = parseFilename(raw)
  if (filename) result.filename = filename.trim()
  const linesMatch = /\{([0-9,\s-]+)\}/.exec(raw)
  if (linesMatch) {
    const parsed = parseLineRanges(linesMatch[1], Math.min(lineCount, 10000))
    if (parsed.length) result.highlightLines = parsed
  }
  const tokens = new Set(
    raw
      .replace(/(?:title|filename)=(?:"[^"]*"|'[^']*'|\S+)/gi, ' ')
      .replace(/\[[^\]]+\]/g, ' ')
      .replace(/\{[^}]+\}/g, ' ')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
  )
  if (tokens.has('live')) result.live = true
  if (tokens.has('stream')) result.stream = true
  if (tokens.has('wrap')) result.wrap = true
  if (tokens.has('no-line-numbers') || tokens.has('nolinenumbers')) result.showLineNumbers = false
  return result
}

export const defaultAstraCodeLabels: CodeBlockLabels = {
  writing: 'Writing',
  ready: 'Ready',
  copy: 'Copy code',
  copied: 'Copied'
}

const LANGUAGE_MAP: Record<string, AgentCodeLanguage> = {
  text: 'text',
  ts: 'typescript',
  typescript: 'typescript',
  mts: 'typescript',
  js: 'typescript',
  javascript: 'typescript',
  mjs: 'typescript',
  cjs: 'typescript',
  tsx: 'tsx',
  jsx: 'tsx',
  mdx: 'tsx',
  vue: 'tsx',
  html: 'tsx',
  xml: 'tsx',
  json: 'json',
  jsonc: 'json',
  diff: 'diff',
  patch: 'diff',
  sh: 'bash',
  bash: 'bash',
  shell: 'bash',
  zsh: 'bash'
}

export function resolveAstraCodeLanguage(raw?: unknown): { language: AgentCodeLanguage; fallbackLabel?: string } {
  const cleaned = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!cleaned) return { language: 'text' }
  const mapped = Object.hasOwn(LANGUAGE_MAP, cleaned) ? LANGUAGE_MAP[cleaned] : undefined
  if (mapped) {
    const needsLabel = cleaned !== mapped && cleaned !== 'ts' && cleaned !== 'sh'
    return { language: mapped, ...(needsLabel ? { fallbackLabel: cleaned } : {}) }
  }
  return { language: 'text', fallbackLabel: cleaned }
}

export type AstraCodeBlockProps = CodeBlockData & AstraCodeBlockOptions & {
  filename?: ReactNode
  status?: CodeBlockStatus
  highlightLines?: number[]
  className?: string
}

export function AstraCodeBlock(props: AstraCodeBlockProps) {
  const streaming = useStreaming()
  const code = typeof props.code === 'string' ? props.code : ''
  const { language, fallbackLabel } = resolveAstraCodeLanguage(props.lang)
  const meta = parseCodeMeta(props.meta, code.split('\n').length)
  const wrap = props.wrap ?? meta.wrap ?? false
  const classes = [
    'imd-astra-code-block',
    wrap && 'imd-astra-code-wrap',
    !props.showStatus && 'imd-astra-code-no-ready',
    props.className
  ].filter(Boolean).join(' ')
  return h(CodeBlock, {
    code,
    language,
    filename: props.filename ?? meta.filename ?? fallbackLabel,
    highlightLines: props.highlightLines ?? meta.highlightLines,
    showLineNumbers: props.showLineNumbers ?? meta.showLineNumbers ?? true,
    wrap,
    maxHeight: props.maxHeight ?? 640,
    copyable: props.copyable ?? true,
    labels: { ...defaultAstraCodeLabels, ...props.labels },
    status: props.status ?? (streaming ? 'streaming' : undefined),
    className: classes
  })
}

export function createAstraCodeBlock(options: AstraCodeBlockOptions = {}) {
  return function MarkdownCodeBlock({ code, lang, meta }: CodeBlockData) {
    return h(AstraCodeBlock, { ...options, code, lang, meta })
  }
}

export const presetAstraCodeBlock = definePreset((options: AstraCodeBlockOptions = {}): Preset => ({
  name: '@intelligent-md/preset-astra/code-block',
  markdown: { code: createAstraCodeBlock(options) }
}))

export { CodeBlock, type CodeBlockLabels, type CodeBlockStatus }
