import type { MouseEvent } from 'react'
import {
  Badge,
  Button,
  Card,
  Drawer,
  DrawerPopup,
  DrawerTitle,
  IconButton,
  Kbd,
  LocaleSwitch,
  Sidebar,
  SidebarItem,
  SidebarSection
} from '@astrafoundry/design/ui'
import { ArrowLeft } from '@astrafoundry/icons/arrow-left'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { BookOpen } from '@astrafoundry/icons/book-open'
import { Menu } from '@astrafoundry/icons/menu'
import { Moon } from '@astrafoundry/icons/moon'
import { Search } from '@astrafoundry/icons/search'
import { Sun } from '@astrafoundry/icons/sun'
import { AstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { buildLocaleLinks, type Locale } from '../shared/i18n.ts'
import { BrandLogo, GitHubLink } from '../shared/logo.tsx'
import { demoHref, docsHref, homeHref, libraries } from '../shared/playground.ts'
import type { Theme } from '../shared/theme.ts'
import {
  getDocGroups,
  getDocPages,
  type DocHeading,
  type DocPage,
  type RelatedDemo
} from './catalog.ts'
import { getDocsCopy } from './i18n.ts'
import { CopyButton } from './renderer.tsx'

function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function DocsHeader({
  locale,
  theme,
  onToggleTheme,
  onOpenSearch,
  onOpenMenu
}: {
  locale: Locale
  theme: Theme
  onToggleTheme: () => void
  onOpenSearch: () => void
  onOpenMenu: () => void
}) {
  const copy = getDocsCopy(locale)
  return <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
    <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2 sm:gap-4">
        <IconButton
          label={copy.openMenu}
          variant="ghost"
          size="sm"
          className="lg:hidden"
          onClick={onOpenMenu}
        >
          <Menu size={18} />
        </IconButton>

        <a href={homeHref()} className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight text-foreground">
          <BrandLogo size={22} />
          <span>intelligent-md</span>
        </a>

        <nav aria-label={copy.siteSwitchAria} className="hidden items-center gap-1 rounded-full bg-secondary p-1 md:flex">
          <a
            href={docsHref()}
            aria-current="page"
            className="rounded-full bg-card px-3 py-1 text-xs font-medium text-foreground shadow-1"
          >
            {copy.docsNavLabel}
          </a>
          {libraries.map(lib => (
            <a
              key={lib.id}
              href={demoHref(lib.id)}
              className="rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {lib.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label={copy.searchButton}
          onClick={onOpenSearch}
          className="gap-2 text-muted-foreground"
        >
          <Search size={14} />
          <span className="hidden sm:inline">{copy.searchButton}</span>
          <Kbd className="hidden md:inline-flex">⌘K</Kbd>
        </Button>

        <LocaleSwitch
          label={copy.localeLabel}
          links={buildLocaleLinks(locale)}
          className="size-8"
        />

        <GitHubLink />

        <IconButton
          label={theme === 'dark' ? copy.toLight : copy.toDark}
          variant="ghost"
          size="sm"
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
      </div>
    </div>
  </header>
}

export function DocsSidebarNav({
  locale,
  currentId,
  onSelect
}: {
  locale: Locale
  currentId: string
  onSelect: (docId: string) => void
}) {
  const copy = getDocsCopy(locale)
  const groups = getDocGroups(locale)
  const pages = getDocPages(locale)
  return <Sidebar aria-label={copy.sidebarAria} className="w-full bg-transparent p-0">
    {groups.map(group => {
      const items = pages.filter(page => page.group === group.id)
      return <SidebarSection key={group.id} title={group.label} className="mb-4">
        {items.map(page => (
          <SidebarItem
            key={page.id}
            href={docsHref(page.id)}
            current={page.id === currentId}
            onClick={event => {
              if (!isPlainClick(event)) return
              event.preventDefault()
              onSelect(page.id)
            }}
          >
            {page.shortTitle}
          </SidebarItem>
        ))}
      </SidebarSection>
    })}

    <SidebarSection title={copy.playgroundsTitle} className="mt-2 border-t border-border pt-4">
      {libraries.map(lib => (
        <SidebarItem key={lib.id} href={demoHref(lib.id)}>
          {lib.label}
        </SidebarItem>
      ))}
    </SidebarSection>
  </Sidebar>
}

export function DocsToc({
  locale,
  headings,
  activeId,
  related,
  onJump
}: {
  locale: Locale
  headings: readonly DocHeading[]
  activeId: string
  related?: readonly RelatedDemo[]
  onJump: (id: string) => void
}) {
  const copy = getDocsCopy(locale)
  const tocItems = headings.filter(item => item.depth >= 2 && item.depth <= 3)
  return <aside aria-label={copy.tocAria} className="hidden xl:block">
    <div className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col gap-5 overflow-y-auto pr-1">
      {tocItems.length > 0 && <div>
        <p className="mb-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{copy.tocHeading}</p>
        <nav className="flex flex-col border-l border-border">
          {tocItems.map(item => {
            const active = item.id === activeId
            return <a
              key={item.id}
              href={'#' + item.id}
              onClick={event => {
                if (!isPlainClick(event)) return
                event.preventDefault()
                onJump(item.id)
              }}
              className={
                '-ml-px border-l-2 py-1.5 text-xs leading-snug transition-colors ' +
                (item.depth === 3 ? 'pl-6 ' : 'pl-3.5 ') +
                (active
                  ? 'border-foreground font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground')
              }
            >
              {item.text}
            </a>
          })}
        </nav>
      </div>}

      {related && related.length > 0 && <Card emphasis="quiet" className="flex flex-col gap-2.5 p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <BookOpen size={14} />
          <span>{copy.relatedTitle}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {related.map(demo => {
            const href = demo.href.startsWith('./#') ? homeHref() + demo.href.slice(2) : demo.href
            return <a
              key={href + demo.label}
              href={href}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <span>{demo.label}</span>
              <ArrowRight size={12} className="shrink-0" />
            </a>
          })}
        </div>
      </Card>}
    </div>
  </aside>
}

export function DocsPager({
  locale,
  prev,
  next,
  onSelect
}: {
  locale: Locale
  prev?: DocPage
  next?: DocPage
  onSelect: (docId: string) => void
}) {
  const copy = getDocsCopy(locale)
  return <nav aria-label={copy.pagerAria} className="mt-12 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-2">
    {prev ? (
      <a
        href={docsHref(prev.id)}
        onClick={event => {
          if (!isPlainClick(event)) return
          event.preventDefault()
          onSelect(prev.id)
        }}
        className="group flex flex-col gap-1 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-foreground/30"
      >
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowLeft size={13} />{copy.prevDoc}
        </span>
        <span className="text-sm font-semibold text-foreground">{prev.title}</span>
      </a>
    ) : <div />}

    {next && (
      <a
        href={docsHref(next.id)}
        onClick={event => {
          if (!isPlainClick(event)) return
          event.preventDefault()
          onSelect(next.id)
        }}
        className="group flex flex-col items-end gap-1 rounded-2xl border border-border bg-card p-4 text-right transition-colors hover:border-foreground/30"
      >
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {copy.nextDoc}<ArrowRight size={13} />
        </span>
        <span className="text-sm font-semibold text-foreground">{next.title}</span>
      </a>
    )}
  </nav>
}

export function SourcePreviewDrawer({
  locale,
  item,
  onClose
}: {
  locale: Locale
  item: { title: string; subtitle: string; lang: string; content: string } | null
  onClose: () => void
}) {
  const copy = getDocsCopy(locale)
  return <Drawer side="right" open={!!item} onOpenChange={open => {
    if (!open) onClose()
  }}>
    <DrawerPopup closeLabel={copy.drawerClose} className="w-[min(44rem,calc(100vw-1rem))] gap-4">
      <div className="flex items-center justify-between gap-3 pr-8">
        <div className="min-w-0">
          <DrawerTitle className="truncate">{item?.title}</DrawerTitle>
          {item && <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{item.subtitle}</p>}
        </div>
        {item && <Badge variant="outline">{item.lang}</Badge>}
      </div>
      {item && <>
        <div className="min-h-0 flex-1 overflow-auto">
          <AstraCodeBlock
            code={item.content}
            lang={item.lang}
            filename={item.subtitle}
            labels={{ ...copy.codeLabels, copy: copy.copySource }}
            wrap={true}
            maxHeight={620}
          />
        </div>
        <div className="flex items-center justify-between">
          <CopyButton text={item.content} label={copy.copySource} copiedLabel={copy.copied} />
        </div>
      </>}
    </DrawerPopup>
  </Drawer>
}
