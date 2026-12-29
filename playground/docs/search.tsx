import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Badge,
  Dialog,
  DialogPopup,
  DialogTitle,
  Empty,
  Input,
  InputGroup,
  InputGroupAddon,
  Kbd
} from '@astrafoundry/design/ui'
import { FileText } from '@astrafoundry/icons/file-text'
import { Hash } from '@astrafoundry/icons/hash'
import { Search } from '@astrafoundry/icons/search'
import { docGroups, docPages, slugifyHeading } from './catalog.ts'

type SearchSection = {
  docId: string
  docTitle: string
  groupLabel: string
  heading?: string
  headingId?: string
  body: string
  bodyLower: string
  titleLower: string
  headingLower: string
}

export type SearchHit = {
  key: string
  docId: string
  docTitle: string
  groupLabel: string
  heading?: string
  headingId?: string
  snippet: string
  score: number
}

const groupLabels = new Map(docGroups.map(group => [group.id, group.label]))

function stripMarkdown(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, match => match.replace(/```[^\n]*\n?/g, ' '))
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_~>#|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildSearchIndex(): SearchSection[] {
  const sections: SearchSection[] = []
  for (const page of docPages) {
    const groupLabel = groupLabels.get(page.group) ?? ''
    const headingCounts = new Map<string, number>()
    let currentHeading: string | undefined
    let currentId: string | undefined
    let buffer: string[] = []
    let inFence = false

    const flush = () => {
      const body = stripMarkdown(buffer.join('\n'))
      if (!body && !currentHeading) return
      sections.push({
        docId: page.id,
        docTitle: page.title,
        groupLabel,
        heading: currentHeading,
        headingId: currentId,
        body: body || page.description,
        bodyLower: (body || page.description).toLowerCase(),
        titleLower: page.title.toLowerCase(),
        headingLower: (currentHeading ?? '').toLowerCase()
      })
      buffer = []
    }

    for (const line of page.source.split('\n')) {
      if (/^ {0,3}(?:```|~~~)/.test(line)) {
        inFence = !inFence
        buffer.push(line)
        continue
      }
      const match = !inFence ? /^(#{1,4})\s+(.+)$/.exec(line) : null
      if (match) {
        flush()
        const depth = match[1].length
        const headingText = match[2].replace(/`/g, '').trim()
        const base = slugifyHeading(headingText) || 'section'
        const seen = headingCounts.get(base) ?? 0
        headingCounts.set(base, seen + 1)
        const id = seen === 0 ? base : `${base}-${seen}`
        currentHeading = depth === 1 ? undefined : headingText
        currentId = depth === 1 ? undefined : id
      } else {
        buffer.push(line)
      }
    }
    flush()
  }
  return sections
}

let cachedIndex: SearchSection[] | null = null

function getSearchIndex(): SearchSection[] {
  if (!cachedIndex) cachedIndex = buildSearchIndex()
  return cachedIndex
}

function makeSnippet(text: string, term: string): string {
  const at = text.toLowerCase().indexOf(term)
  if (at < 0) return text.slice(0, 110) + (text.length > 110 ? '…' : '')
  const start = Math.max(0, at - 34)
  const end = Math.min(text.length, at + term.length + 76)
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
}

export function searchDocs(rawQuery: string, limit = 16): SearchHit[] {
  const query = rawQuery.trim().toLowerCase()
  if (!query) {
    return docPages.map(page => ({
      key: page.id,
      docId: page.id,
      docTitle: page.title,
      groupLabel: groupLabels.get(page.group) ?? '',
      snippet: page.description,
      score: 1
    }))
  }
  const tokens = query.split(/\s+/).filter(Boolean)
  const hits: SearchHit[] = []
  const perDoc = new Map<string, number>()

  for (const section of getSearchIndex()) {
    const combined = `${section.titleLower} ${section.headingLower} ${section.bodyLower}`
    if (!tokens.every(token => combined.includes(token))) continue
    let score = 0
    for (const token of tokens) {
      if (section.titleLower.includes(token)) score += 6
      if (section.headingLower.includes(token)) score += 4
      if (section.bodyLower.includes(token)) score += 1
    }
    hits.push({
      key: `${section.docId}:${section.headingId ?? 'top'}:${hits.length}`,
      docId: section.docId,
      docTitle: section.docTitle,
      groupLabel: section.groupLabel,
      heading: section.heading,
      headingId: section.headingId,
      snippet: makeSnippet(section.body, tokens[0]),
      score
    })
  }

  hits.sort((a, b) => b.score - a.score)
  const deduped: SearchHit[] = []
  for (const hit of hits) {
    const count = perDoc.get(hit.docId) ?? 0
    if (count >= 3) continue
    perDoc.set(hit.docId, count + 1)
    deduped.push(hit)
    if (deduped.length >= limit) break
  }
  return deduped
}

function SearchResultsList({
  results,
  activeIndex,
  onHover,
  onChoose
}: {
  results: readonly SearchHit[]
  activeIndex: number
  onHover: (index: number) => void
  onChoose: (hit: SearchHit) => void
}) {
  if (results.length === 0) {
    return <Empty
      icon={<Search size={24} />}
      title="没有找到匹配的文档"
      description="试试搜索组件名、API 名称或中文关键词。"
    />
  }
  return <div className="flex flex-col gap-1">
    {results.map((hit, index) => (
      <button
        key={hit.key}
        type="button"
        role="option"
        aria-selected={index === activeIndex}
        onMouseEnter={() => onHover(index)}
        onClick={() => onChoose(hit)}
        className={
          'flex w-full flex-col gap-1 rounded-xl px-3.5 py-2.5 text-left transition-colors ' +
          (index === activeIndex ? 'bg-secondary text-foreground' : 'hover:bg-secondary/60')
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {hit.heading
            ? <Hash size={14} className="shrink-0 text-muted-foreground" />
            : <FileText size={14} className="shrink-0 text-muted-foreground" />}
          <span className="text-sm font-medium text-foreground">{hit.docTitle}</span>
          {hit.heading && <span className="text-xs text-muted-foreground">/ {hit.heading}</span>}
          <Badge variant="outline" className="ml-auto text-[11px]">{hit.groupLabel}</Badge>
        </div>
        <p className="line-clamp-2 pl-5 text-xs leading-relaxed text-muted-foreground">{hit.snippet}</p>
      </button>
    ))}
  </div>
}

export function DocsSearchDialog({
  open,
  onOpenChange,
  onSelect
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (docId: string, hash?: string) => void
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useMemo(() => searchDocs(query), [query])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(timer)
  }, [open])

  function choose(hit: SearchHit | undefined) {
    if (!hit) return
    onOpenChange(false)
    onSelect(hit.docId, hit.headingId)
  }

  function handleKeyDown(key: string, preventDefault: () => void) {
    if (key === 'ArrowDown') {
      preventDefault()
      setActiveIndex(i => Math.min(i + 1, Math.max(0, results.length - 1)))
    } else if (key === 'ArrowUp') {
      preventDefault()
      setActiveIndex(i => Math.max(i - 1, 0))
    } else if (key === 'Enter') {
      preventDefault()
      choose(results[activeIndex])
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogPopup size="lg" closeLabel="关闭搜索" className="gap-4 p-5">
      <DialogTitle className="text-base">搜索文档</DialogTitle>
      <InputGroup>
        <InputGroupAddon><Search size={16} /></InputGroupAddon>
        <Input
          ref={inputRef}
          aria-label="搜索文档内容"
          placeholder="搜索主题、API 或关键词（如 replaceComponents、KaTeX、BYOK）…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => handleKeyDown(e.key, () => e.preventDefault())}
        />
      </InputGroup>

      <div className="max-h-[55dvh] overflow-y-auto pr-1" role="listbox" aria-label="文档搜索结果">
        <SearchResultsList
          results={results}
          activeIndex={activeIndex}
          onHover={setActiveIndex}
          onChoose={choose}
        />
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <span>共检索 {docPages.length} 篇文档</span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <Kbd>↑</Kbd><Kbd>↓</Kbd> 选择 · <Kbd>Enter</Kbd> 打开 · <Kbd>Esc</Kbd> 关闭
        </span>
      </div>
    </DialogPopup>
  </Dialog>
}
