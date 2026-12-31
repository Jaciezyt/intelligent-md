import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode
} from 'react'
import { Separator } from '@astrafoundry/design/ui'
import { ExternalLink } from '@astrafoundry/icons/external-link'
import { AstraTableCell, AstraTableHead, createAstraMarkdownRoutes } from '@intelligent-md/preset-astra'
import { AstraCodeBlock, parseCodeMeta } from '@intelligent-md/preset-astra/code-block'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { createIntelligentMD, type MarkdownRoutes, type Session } from '@intelligent-md/runtime'
import readmeHeroUrl from '../../docs/assets/readme-hero.gif'
import type { Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo.tsx'
import { DocsCallout, DocsKbd, DocsMark, replaceBrInCells, type DocsCalloutProps } from './callouts.tsx'
import {
  extractHeadings,
  resolveDocLink,
  type DocHeading,
  type DocPage,
  type ExampleFile
} from './catalog.ts'
import { getDocsCopy } from './i18n.ts'
import { DocsLiveDemo } from './live-demo.tsx'

export { CopyButton } from './copy-button.tsx'

type DocsNavContextValue = {
  locale: Locale
  currentDocPath: string
  onNavigateDoc: (docId: string, hash?: string) => void
  onJumpHash: (hash: string) => void
  onOpenExample: (file: ExampleFile) => void
}

const DocsNavContext = createContext<DocsNavContextValue | null>(null)
const docImages: Record<string, string> = {
  'docs/assets/readme-hero.gif': readmeHeroUrl
}
const docsRuntime = createIntelligentMD({
  layouts: false,
  components: {},
  dialects: true,
  images: url => docImages[url] ?? true
})

function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

function DocsCodeBlock({ code, lang, meta }: { code?: unknown; lang?: unknown; meta?: unknown }) {
  const nav = useContext(DocsNavContext)
  const locale = nav?.locale ?? 'zh'
  const parsed = parseCodeMeta(meta)
  const rawLang = typeof lang === 'string' ? lang.trim().toLowerCase() : ''
  const rawCode = typeof code === 'string' ? code : ''

  if (parsed.live && (rawLang === 'mdx' || rawLang === 'mdc')) {
    return <DocsLiveDemo
      initialCode={rawCode}
      format={rawLang}
      title={parsed.filename}
      locale={locale}
    />
  }

  const labels = getDocsCopy(locale).codeLabels
  return <AstraCodeBlock
    code={code}
    lang={lang}
    meta={meta}
    labels={labels}
    maxHeight={640}
  />
}

function DocsTableHead({ children, ...props }: ComponentProps<typeof AstraTableHead>) {
  return <AstraTableHead {...props}>{replaceBrInCells(children)}</AstraTableHead>
}

function DocsTableCell({ children, ...props }: ComponentProps<typeof AstraTableCell>) {
  return <AstraTableCell {...props}>{replaceBrInCells(children)}</AstraTableCell>
}

function DocsBlockquote({ children }: { children?: ReactNode }) {
  return <blockquote className="docs-blockquote">{children}</blockquote>
}

function DocsCalloutRoute(props: Omit<DocsCalloutProps, 'locale'>) {
  const nav = useContext(DocsNavContext)
  return <DocsCallout {...props} locale={nav?.locale ?? 'zh'} />
}

function DocsSeparator() {
  return <Separator className="my-3" />
}

function DocsImage({ src, alt, title, width, height }: {
  src?: unknown
  alt?: unknown
  title?: unknown
  width?: unknown
  height?: unknown
}) {
  if (src === 'docs/assets/logo.svg') {
    return <span className="docs-brand-logo" role="img" aria-label={typeof alt === 'string' ? alt : 'intelligent-md'}>
      <BrandLogo size={68} />
    </span>
  }
  return <img
    src={typeof src === 'string' ? src : undefined}
    alt={typeof alt === 'string' ? alt : ''}
    title={typeof title === 'string' ? title : undefined}
    width={typeof width === 'number' ? width : undefined}
    height={typeof height === 'number' ? height : undefined}
  />
}

function DocsLink({ href, children }: { href?: unknown; children?: ReactNode }) {
  const nav = useContext(DocsNavContext)
  const rawHref = typeof href === 'string' ? href : ''
  if (!nav || !rawHref) return <a>{children}</a>
  const resolved = resolveDocLink(nav.currentDocPath, rawHref)

  if (resolved.kind === 'locale') {
    return <a href={resolved.href} hrefLang={resolved.locale === 'zh' ? 'zh-CN' : 'en'}>{children}</a>
  }
  if (resolved.kind === 'doc') {
    return <a
      href={resolved.href}
      onClick={event => {
        if (!isPlainClick(event)) return
        event.preventDefault()
        nav.onNavigateDoc(resolved.docId, resolved.hash)
      }}
    >
      {children}
    </a>
  }
  if (resolved.kind === 'hash') {
    return <a
      href={'#' + resolved.hash}
      onClick={event => {
        if (!isPlainClick(event)) return
        event.preventDefault()
        nav.onJumpHash(resolved.hash)
      }}
    >
      {children}
    </a>
  }
  if (resolved.kind === 'example') {
    return <a
      href={'#example-' + resolved.file.name}
      className="docs-example-link"
      onClick={event => {
        if (!isPlainClick(event)) return
        event.preventDefault()
        nav.onOpenExample(resolved.file)
      }}
    >
      {children}
    </a>
  }
  if (resolved.kind === 'external') {
    return <a href={resolved.href} target="_blank" rel="noreferrer" className="docs-external-link">
      <span>{children}</span>
      <ExternalLink size={12} className="inline shrink-0 align-baseline opacity-70" />
    </a>
  }
  if (resolved.kind === 'repo') {
    return <span className="docs-repo-ref" title={resolved.repoPath}>{children}</span>
  }
  return <a href={resolved.href}>{children}</a>
}

const docsMarkdownRoutes: MarkdownRoutes = {
  ...createAstraMarkdownRoutes(true),
  hr: DocsSeparator,
  img: DocsImage,
  th: DocsTableHead,
  td: DocsTableCell,
  code: DocsCodeBlock,
  blockquote: DocsBlockquote,
  callout: DocsCalloutRoute,
  kbd: DocsKbd,
  mark: DocsMark,
  a: DocsLink
}

type RenderedDoc = {
  docKey: string
  session: Session
  headings: DocHeading[]
}

export function DocsArticle({
  locale,
  doc,
  onHeadings,
  onNavigateDoc,
  onJumpHash,
  onOpenExample
}: {
  locale: Locale
  doc: DocPage
  onHeadings: (headings: DocHeading[]) => void
  onNavigateDoc: (docId: string, hash?: string) => void
  onJumpHash: (hash: string) => void
  onOpenExample: (file: ExampleFile) => void
}) {
  const [rendered, setRendered] = useState<RenderedDoc | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const docKey = `${locale}:${doc.id}`

  useLayoutEffect(() => {
    const session = docsRuntime.open({ documentId: 'doc-' + docKey, format: 'mdx' })
    session.append(doc.source)
    session.finish()
    const headings = extractHeadings(session.getSnapshot().tree.children)
    setRendered({ docKey, session, headings })
    onHeadings(headings)
    return () => {
      session.dispose()
    }
  }, [doc, docKey, onHeadings])

  useLayoutEffect(() => {
    const root = containerRef.current
    if (!root || !rendered || rendered.docKey !== docKey) return
    const nodes = [...root.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter(el => !el.closest('.docs-live-demo'))
    rendered.headings.forEach((heading, index) => {
      const element = nodes[index]
      if (element) element.id = heading.id
    })
  }, [rendered, docKey])

  const navValue: DocsNavContextValue = {
    locale,
    currentDocPath: doc.path,
    onNavigateDoc,
    onJumpHash,
    onOpenExample
  }

  return <DocsNavContext.Provider value={navValue}>
    <div ref={containerRef} className="docs-prose">
      {rendered && rendered.docKey === docKey && (
        <IntelligentMarkdown key={docKey} session={rendered.session} markdown={docsMarkdownRoutes} />
      )}
    </div>
  </DocsNavContext.Provider>
}
