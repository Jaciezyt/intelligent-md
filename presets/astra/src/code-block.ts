import { createElement as h, type ReactNode } from 'react'
import {
  CodeBlock,
  type CodeBlockLabels,
  type CodeBlockStatus
} from '@astrafoundry/design/beui/agents/code-block'
import type { AgentCodeLanguage } from '@astrafoundry/design/beui/agents/agent-code'
import { definePreset, type Preset } from '@intelligent-md/runtime'

export type AstraCodeBlockOptions = {
  labels?: Partial<CodeBlockLabels>
  showLineNumbers?: boolean
  showStatus?: boolean
  maxHeight?: number
  wrap?: boolean
  copyable?: boolean
}

export type AstraCodeBlockProps = {
  code?: unknown
  lang?: unknown
  meta?: unknown
  filename?: ReactNode
  status?: CodeBlockStatus
  showLineNumbers?: boolean
  showStatus?: boolean
  highlightLines?: number[]
  maxHeight?: number
  wrap?: boolean
  copyable?: boolean
  labels?: Partial<CodeBlockLabels>
  className?: string
}

export type ParsedCodeMeta = {
  filename?: string
  highlightLines?: number[]
  wrap?: boolean
  live?: boolean
  stream?: boolean
  showLineNumbers?: boolean
}

function parseLineRanges(raw: string): number[] {
  const lines = new Set<number>()
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed)
    if (range) {
      const start = Number(range[1])
      const end = Number(range[2])
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
        if (i > 0) lines.add(i)
      }
      continue
    }
    const single = Number(trimmed)
    if (Number.isInteger(single) && single > 0) lines.add(single)
  }
  return [...lines].sort((a, b) => a - b)
}

export function parseCodeMeta(raw?: unknown): ParsedCodeMeta {
  if (typeof raw !== 'string' || !raw.trim()) return {}
  const result: ParsedCodeMeta = {}
  const titleMatch = /(?:^|\s)(?:title|filename)=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(raw)
  const bracketMatch = /(?:^|\s)\[([^\]]+)\](?=\s|$)/.exec(raw)
  const filename = titleMatch?.[1] ?? titleMatch?.[2] ?? titleMatch?.[3] ?? bracketMatch?.[1]
  if (filename) result.filename = filename.trim()
  const linesMatch = /\{([0-9,\s-]+)\}/.exec(raw)
  if (linesMatch) {
    const parsed = parseLineRanges(linesMatch[1])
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
  if (!cleaned) return { language: 'bash' }
  const mapped = LANGUAGE_MAP[cleaned]
  if (mapped) {
    const needsLabel = cleaned !== mapped && cleaned !== 'ts' && cleaned !== 'sh'
    return { language: mapped, ...(needsLabel ? { fallbackLabel: cleaned } : {}) }
  }
  return { language: 'bash', fallbackLabel: cleaned }
}

export function AstraCodeBlock({
  code,
  lang,
  meta,
  filename,
  status = 'complete',
  showLineNumbers,
  showStatus = false,
  highlightLines,
  maxHeight = 640,
  wrap,
  copyable = true,
  labels,
  className
}: AstraCodeBlockProps) {
  const text = typeof code === 'string' ? code : ''
  const resolved = resolveAstraCodeLanguage(lang)
  const parsedMeta = parseCodeMeta(meta)
  const mergedLabels: CodeBlockLabels = labels
    ? { ...defaultAstraCodeLabels, ...labels }
    : defaultAstraCodeLabels
  const classes = ['imd-astra-code-block', !showStatus && 'imd-astra-code-no-ready', className]
    .filter(Boolean)
    .join(' ')
  return h(CodeBlock, {
    code: text,
    language: resolved.language,
    filename: filename ?? parsedMeta.filename ?? resolved.fallbackLabel,
    status,
    showLineNumbers: showLineNumbers ?? parsedMeta.showLineNumbers ?? true,
    highlightLines: highlightLines ?? parsedMeta.highlightLines,
    maxHeight,
    wrap: wrap ?? parsedMeta.wrap ?? false,
    copyable,
    labels: mergedLabels,
    className: classes
  })
}

export const presetAstraCodeBlock = definePreset((options: AstraCodeBlockOptions = {}): Preset => {
  const MarkdownCodeBlock = ({ code, lang, meta }: { code?: unknown; lang?: unknown; meta?: unknown }) => h(AstraCodeBlock, {
    code,
    lang,
    meta,
    labels: options.labels,
    showLineNumbers: options.showLineNumbers,
    showStatus: options.showStatus,
    maxHeight: options.maxHeight,
    wrap: options.wrap,
    copyable: options.copyable
  })
  return {
    name: '@intelligent-md/preset-astra/code-block',
    markdown: {
      code: MarkdownCodeBlock
    }
  }
})

export { CodeBlock, type CodeBlockLabels, type CodeBlockStatus }
