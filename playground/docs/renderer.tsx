import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactElement,
  type ReactNode
} from 'react'
import { Button, Separator } from '@astrafoundry/design/ui'
import { Check } from '@astrafoundry/icons/check'
import { Copy } from '@astrafoundry/icons/copy'
import { ExternalLink } from '@astrafoundry/icons/external-link'
import { AstraTableCell, AstraTableHead, createAstraMarkdownRoutes } from '@intelligent-md/preset-astra'
import { AstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { createIntelligentMD, type MarkdownRoutes, type Session } from '@intelligent-md/runtime'
import type { Locale } from '../shared/i18n.ts'
import {
  extractHeadings,
  resolveDocLink,
  type DocHeading,
  type DocPage,
  type ExampleFile
} from './catalog.ts'
import { getDocsCopy } from './i18n.ts'

type DocsNavContextValue = {
  locale: Locale
  currentDocPath: string
  onNavigateDoc: (docId: string, hash?: string) => void
  onJumpHash: (hash: string) => void
  onOpenExample: (file: ExampleFile) => void
}

const DocsNavContext = createContext<DocsNavContextValue | null>(null)
const docsRuntime = createIntelligentMD({ layouts: false, components: {} })

function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function CopyButton({
  text,
  label = '复制',
  copiedLabel = '已复制'
}: {
  text: string
  label?: string
  copiedLabel?: string
}) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch { /* Clipboard unavailable in non-secure contexts. */ }
  }

  return <Button size="sm" variant="ghost" onClick={copy}>
    {copied ? <Check size={14} /> : <Copy size={14} />}
    {copied ? copiedLabel : label}
  </Button>
}

function DocsCodeBlock({ code, lang }: { code?: unknown; lang?: unknown }) {
  const nav = useContext(DocsNavContext)
  const labels = getDocsCopy(nav?.locale ?? 'zh').codeLabels
  return <AstraCodeBlock
    code={code}
    lang={lang}
    labels={labels}
    maxHeight={640}
  />
}

function replaceBrInCells(node: ReactNode): ReactNode {
  if (typeof node === 'string') {
    return /^<br\s*\/?>$/i.test(node.trim()) ? <br /> : node
  }
  if (Array.isArray(node)) return Children.map(node, replaceBrInCells)
  if (!isValidElement(node)) return node
  if (node.type === 'code' || node.type === 'pre') return node
  const element = node as ReactElement<{ children?: ReactNode }>
  if (element.props.children === undefined) return node
  return cloneElement(element, undefined, replaceBrInCells(element.props.children))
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

function DocsSeparator() {
  return <Separator className="my-3" />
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
  th: DocsTableHead,
  td: DocsTableCell,
  code: DocsCodeBlock,
  blockquote: DocsBlockquote,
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
    const nodes = root.querySelectorAll('h1, h2, h3, h4, h5, h6')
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
