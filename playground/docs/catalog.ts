import type { DocNode } from '@intelligent-md/core'
import { buildLocaleHref, type Locale } from '../shared/i18n.ts'
import { demoHref, docsHref, homeHref } from '../shared/playground.ts'
import { docGroupsByLocale, docPagesByLocale, exampleFiles } from './catalog-data.ts'

export { exampleFiles } from './catalog-data.ts'

export type DocGroupId = 'start' | 'guides' | 'kits' | 'reference'
export type RelatedDemo = { label: string; href: string }
export type ExampleFile = { path: string; name: string; lang: string; content: string }
export type DocHeading = { id: string; depth: number; text: string }

export type DocPage = {
  id: string
  group: DocGroupId
  title: string
  shortTitle: string
  path: string
  description: string
  source: string
  related?: readonly RelatedDemo[]
}

export type ResolvedDocLink =
  | { kind: 'hash'; hash: string }
  | { kind: 'doc'; docId: string; hash?: string; href: string }
  | { kind: 'locale'; locale: Locale; href: string }
  | { kind: 'playground'; href: string }
  | { kind: 'example'; file: ExampleFile }
  | { kind: 'external'; href: string }
  | { kind: 'repo'; repoPath: string }

export const docGroups = docGroupsByLocale.zh
export const docPages = docPagesByLocale.zh
export const defaultDocId = docPagesByLocale.zh[0].id

const docByIdByLocale: Record<Locale, Map<string, DocPage>> = {
  zh: new Map(docPagesByLocale.zh.map(page => [page.id, page])),
  en: new Map(docPagesByLocale.en.map(page => [page.id, page]))
}

const docIdByPath = new Map<string, string>([
  ...docPagesByLocale.zh.map(page => [page.path, page.id] as const),
  ...docPagesByLocale.en.map(page => [page.path, page.id] as const)
])

const exampleByPath = new Map(exampleFiles.map(file => [file.path, file]))

export function getDocGroups(locale: Locale = 'zh') {
  return docGroupsByLocale[locale]
}

export function getDocPages(locale: Locale = 'zh') {
  return docPagesByLocale[locale]
}

export function getDocPage(id?: string | null, locale: Locale = 'zh'): DocPage {
  const map = docByIdByLocale[locale]
  if (id && map.has(id)) return map.get(id)!
  return docPagesByLocale[locale][0]
}

export function getAdjacentDocs(id: string, locale: Locale = 'zh'): { prev?: DocPage; next?: DocPage } {
  const pages = docPagesByLocale[locale]
  const index = pages.findIndex(page => page.id === id)
  if (index < 0) return {}
  return {
    prev: index > 0 ? pages[index - 1] : undefined,
    next: index + 1 < pages.length ? pages[index + 1] : undefined
  }
}

export function resolveRepoPath(baseFile: string, relative: string): string {
  const baseParts = baseFile.split('/').slice(0, -1)
  const parts = relative.startsWith('/') ? [] : [...baseParts]
  for (const segment of relative.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') parts.pop()
    else parts.push(segment)
  }
  return parts.join('/')
}

function playgroundTarget(repoPath: string): string | undefined {
  if (repoPath === 'playground/site/main.tsx') return homeHref()
  if (repoPath === 'playground/element/main.ts') return demoHref('element')
  if (repoPath === 'playground/astra/main.tsx') return demoHref('astra')
  if (repoPath === 'playground/reka/main.ts') return demoHref('reka')
  return undefined
}

function resolveSpecialHref(rawHref: string): ResolvedDocLink | undefined {
  if (rawHref.startsWith('#')) return { kind: 'hash', hash: rawHref.slice(1) }
  if (/^https?:\/\//i.test(rawHref)) return { kind: 'external', href: rawHref }
  if (rawHref.startsWith('?docs')) {
    const [searchPart, hash] = rawHref.split('#', 2)
    const docId = getDocPage(new URLSearchParams(searchPart).get('docs')).id
    return { kind: 'doc', docId, hash, href: docsHref(docId, hash) }
  }
  if (rawHref.startsWith('?') || rawHref === './' || rawHref === '/') {
    return { kind: 'playground', href: rawHref === './' || rawHref === '/' ? homeHref() : rawHref }
  }
  if (rawHref.startsWith('./#')) {
    return { kind: 'playground', href: homeHref() + rawHref.slice(2) }
  }
  return undefined
}

export function resolveDocLink(currentDocPath: string, rawHref: string): ResolvedDocLink {
  const special = resolveSpecialHref(rawHref)
  if (special) return special
  const hashIndex = rawHref.indexOf('#')
  const pathPart = hashIndex >= 0 ? rawHref.slice(0, hashIndex) : rawHref
  const hash = hashIndex >= 0 ? rawHref.slice(hashIndex + 1) : undefined
  const repoPath = resolveRepoPath(currentDocPath, pathPart)
  if (currentDocPath === 'README.md' && repoPath === 'README.zh-CN.md') {
    return { kind: 'locale', locale: 'zh', href: buildLocaleHref('zh') }
  }
  if (currentDocPath === 'README.zh-CN.md' && repoPath === 'README.md') {
    return { kind: 'locale', locale: 'en', href: buildLocaleHref('en') }
  }
  const docId = docIdByPath.get(repoPath)
  if (docId) return { kind: 'doc', docId, hash, href: docsHref(docId, hash) }
  const playgroundHref = playgroundTarget(repoPath)
  if (playgroundHref) return { kind: 'playground', href: playgroundHref }
  const example = exampleByPath.get(repoPath)
  if (example) return { kind: 'example', file: example }
  return { kind: 'repo', repoPath }
}

function nodePlainText(nodes: readonly DocNode[]): string {
  return nodes.map(node => {
    if ('value' in node) return node.value
    if ('children' in node) return nodePlainText(node.children)
    return ''
  }).join('')
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function extractHeadings(nodes: readonly DocNode[]): DocHeading[] {
  const counts = new Map<string, number>()
  const out: DocHeading[] = []
  function visit(list: readonly DocNode[]) {
    for (const node of list) {
      if (node.type === 'heading') {
        const text = nodePlainText(node.children).trim()
        const base = slugifyHeading(text) || 'section'
        const seen = counts.get(base) ?? 0
        counts.set(base, seen + 1)
        out.push({ id: seen === 0 ? base : `${base}-${seen}`, depth: node.depth, text })
      } else if ('children' in node) {
        visit(node.children)
      }
    }
  }
  visit(nodes)
  return out
}

export function findHeadingId(headings: readonly DocHeading[], rawHash: string): string | undefined {
  let target = rawHash.replace(/^#/, '')
  try {
    target = decodeURIComponent(target)
  } catch { /* Keep raw hash when percent-decoding fails. */ }
  const normalized = target.trim().toLowerCase()
  if (!normalized) return undefined
  return headings.find(h => h.id.toLowerCase() === normalized)?.id
    ?? headings.find(h => h.id.toLowerCase().startsWith(normalized + '-'))?.id
    ?? headings.find(h => h.id.toLowerCase().startsWith(normalized))?.id
}
