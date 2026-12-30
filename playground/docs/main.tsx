import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Drawer, DrawerPopup, DrawerTitle } from '@astrafoundry/design/ui'
import { FileCode } from '@astrafoundry/icons/file-code'
import { useLocale, type Locale } from '../shared/i18n.ts'
import { docsHref } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import {
  findHeadingId,
  getAdjacentDocs,
  getDocGroups,
  getDocPage,
  type DocHeading,
  type ExampleFile
} from './catalog.ts'
import { getDocsCopy } from './i18n.ts'
import {
  DocsHeader,
  DocsPager,
  DocsSidebarNav,
  DocsToc,
  SourcePreviewDrawer
} from './layout.tsx'
import { DocsArticle } from './renderer.tsx'
import { DocsSearchDialog } from './search.tsx'
import './style.css'

function readDocLocation(locale: Locale): { docId: string; hash: string } {
  const query = new URLSearchParams(location.search)
  const doc = getDocPage(query.get('docs'), locale)
  return { docId: doc.id, hash: location.hash.replace(/^#/, '') }
}

function useActiveHeading(headings: readonly DocHeading[]): [string, (id: string) => void] {
  const [activeId, setActiveId] = useState('')

  useEffect(() => {
    const toc = headings.filter(item => item.depth >= 2 && item.depth <= 3)
    if (!toc.length) {
      setActiveId('')
      return
    }
    setActiveId(toc[0].id)
    const update = () => {
      let current = toc[0].id
      for (const item of toc) {
        const el = document.getElementById(item.id)
        if (el && el.getBoundingClientRect().top <= 112) current = item.id
      }
      setActiveId(current)
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [headings])

  return [activeId, setActiveId]
}

type SourcePreviewItem = {
  title: string
  subtitle: string
  lang: string
  content: string
}

function useDocsNavigation(
  locale: Locale,
  headings: readonly DocHeading[],
  setActiveHeading: (id: string) => void,
  onCloseMenu: () => void
) {
  const [loc, setLoc] = useState(() => readDocLocation(locale))
  const doc = getDocPage(loc.docId, locale)
  const copy = getDocsCopy(locale)

  useEffect(() => {
    document.title = `${doc.title} · ${copy.titleSuffix}`
  }, [doc.title, copy.titleSuffix])

  useEffect(() => {
    const onPopState = () => setLoc(readDocLocation(locale))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [locale])

  const scrollToHash = useCallback((rawHash: string, available: readonly DocHeading[]) => {
    const resolved = findHeadingId(available, rawHash)
    if (!resolved) return false
    const element = document.getElementById(resolved)
    if (!element) return false
    element.scrollIntoView({ behavior: 'instant', block: 'start' })
    setActiveHeading(resolved)
    return true
  }, [setActiveHeading])

  useEffect(() => {
    if (!headings.length) return
    if (loc.hash) scrollToHash(loc.hash, headings)
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [doc.id, loc.hash, headings, scrollToHash])

  const navigateDoc = useCallback((nextDocId: string, hash?: string) => {
    const resolvedDoc = getDocPage(nextDocId, locale)
    const cleanHash = hash?.replace(/^#/, '') ?? ''
    history.pushState(null, '', docsHref(resolvedDoc.id, cleanHash || undefined))
    setLoc({ docId: resolvedDoc.id, hash: cleanHash })
    onCloseMenu()
    if (resolvedDoc.id === doc.id) {
      if (cleanHash) scrollToHash(cleanHash, headings)
      else window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [doc.id, headings, locale, onCloseMenu, scrollToHash])

  const jumpHash = useCallback((rawHash: string) => {
    const resolved = findHeadingId(headings, rawHash) ?? rawHash.replace(/^#/, '')
    if (!resolved) return
    history.replaceState(null, '', docsHref(doc.id, resolved))
    setLoc(current => ({ ...current, hash: resolved }))
    scrollToHash(resolved, headings)
  }, [doc.id, headings, scrollToHash])

  return { doc, navigateDoc, jumpHash }
}

function DocsApp() {
  const locale = useLocale()
  const copy = getDocsCopy(locale)
  const groupLabels = new Map(getDocGroups(locale).map(group => [group.id, group.label]))
  const [theme, setTheme] = useState<Theme>(() => initTheme())
  const [headings, setHeadings] = useState<DocHeading[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sourcePreview, setSourcePreview] = useState<SourcePreviewItem | null>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const [activeHeading, setActiveHeading] = useActiveHeading(headings)
  const { doc, navigateDoc, jumpHash } = useDocsNavigation(locale, headings, setActiveHeading, closeMenu)
  const { prev, next } = getAdjacentDocs(doc.id, locale)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(open => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const openExample = useCallback((file: ExampleFile) => {
    setSourcePreview({ title: file.name, subtitle: file.path, lang: file.lang, content: file.content })
  }, [])

  return <div className="min-h-dvh bg-background text-foreground">
    <DocsHeader
      locale={locale}
      theme={theme}
      onToggleTheme={() => setTheme(current => applyTheme(current === 'dark' ? 'light' : 'dark'))}
      onOpenSearch={() => setSearchOpen(true)}
      onOpenMenu={() => setMenuOpen(true)}
    />

    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:px-8 xl:grid-cols-[248px_minmax(0,1fr)_224px]">
      <aside className="hidden lg:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-2">
          <DocsSidebarNav locale={locale} currentId={doc.id} onSelect={id => navigateDoc(id)} />
        </div>
      </aside>

      <div className="min-w-0 max-w-3xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="soft">{groupLabels.get(doc.group)}</Badge>
            <span className="font-mono text-xs text-muted-foreground">{doc.path}</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setSourcePreview({ title: doc.title, subtitle: doc.path, lang: 'markdown', content: doc.source })}>
            <FileCode size={14} />{copy.viewSource}
          </Button>
        </div>

        <DocsArticle locale={locale} doc={doc} onHeadings={setHeadings} onNavigateDoc={navigateDoc} onJumpHash={jumpHash} onOpenExample={openExample} />
        <DocsPager locale={locale} prev={prev} next={next} onSelect={id => navigateDoc(id)} />
      </div>

      <DocsToc locale={locale} headings={headings} activeId={activeHeading} related={doc.related} onJump={jumpHash} />
    </div>

    <Drawer side="left" open={menuOpen} onOpenChange={setMenuOpen}>
      <DrawerPopup closeLabel={copy.closeMenu} className="w-[min(20rem,calc(100vw-2rem))] gap-4">
        <DrawerTitle>{copy.menuTitle}</DrawerTitle>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DocsSidebarNav locale={locale} currentId={doc.id} onSelect={id => navigateDoc(id)} />
        </div>
      </DrawerPopup>
    </Drawer>

    <DocsSearchDialog
      locale={locale}
      open={searchOpen}
      onOpenChange={setSearchOpen}
      onSelect={(docId, hash) => navigateDoc(docId, hash)}
    />

    <SourcePreviewDrawer locale={locale} item={sourcePreview} onClose={() => setSourcePreview(null)} />
  </div>
}

export function getTitle(locale: Locale) {
  return getDocsCopy(locale).defaultTitle
}

export const bodyClass = 'docs-page'
export const Component = DocsApp
