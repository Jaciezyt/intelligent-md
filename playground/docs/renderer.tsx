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
  type MouseEvent,
  type ReactElement,
  type ReactNode
} from 'react'
import { Button, Separator } from '@astrafoundry/design/ui'
import { Check } from '@astrafoundry/icons/check'
import { Copy } from '@astrafoundry/icons/copy'
import { ExternalLink } from '@astrafoundry/icons/external-link'
import { Terminal } from '@astrafoundry/icons/terminal'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { createIntelligentMD, type MarkdownRoutes, type Session } from '@intelligent-md/runtime'
import { HighlightedCode } from '../shared/highlight.tsx'
import {
  extractHeadings,
  resolveDocLink,
  type DocHeading,
  type DocPage,
  type ExampleFile
} from './catalog.ts'

type DocsNavContextValue = {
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

export function CopyButton({ text, label = '复制' }: { text: string; label?: string }) {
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
    {copied ? '已复制' : label}
  </Button>
}

function DocsCodeBlock({ code, lang }: { code?: unknown; lang?: unknown }) {
  const text = typeof code === 'string' ? code : ''
  const language = typeof lang === 'string' && lang ? lang : 'text'
  return <div className="docs-code-block">
    <div className="docs-code-head">
      <span className="docs-code-lang">
        <Terminal size={13} />
        <span>{language}</span>
      </span>
      <CopyButton text={text} />
    </div>
    <HighlightedCode code={text} lang={language} className="docs-code-pre" />
  </div>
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

function DocsTable({ children }: { children?: ReactNode }) {
  return <div className="docs-table-wrap">
    <table className="docs-table">{replaceBrInCells(children)}</table>
  </div>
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
  hr: DocsSeparator,
  code: DocsCodeBlock,
  table: DocsTable,
  blockquote: DocsBlockquote,
  a: DocsLink
}

type RenderedDoc = {
  docId: string
  session: Session
  headings: DocHeading[]
}

export function DocsArticle({
  doc,
  onHeadings,
  onNavigateDoc,
  onJumpHash,
  onOpenExample
}: {
  doc: DocPage
  onHeadings: (headings: DocHeading[]) => void
  onNavigateDoc: (docId: string, hash?: string) => void
  onJumpHash: (hash: string) => void
  onOpenExample: (file: ExampleFile) => void
}) {
  const [rendered, setRendered] = useState<RenderedDoc | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const session = docsRuntime.open({ documentId: 'doc-' + doc.id, format: 'mdx' })
    session.append(doc.source)
    session.finish()
    const headings = extractHeadings(session.getSnapshot().tree.children)
    setRendered({ docId: doc.id, session, headings })
    onHeadings(headings)
    return () => {
      session.dispose()
    }
  }, [doc, onHeadings])

  useLayoutEffect(() => {
    const root = containerRef.current
    if (!root || !rendered || rendered.docId !== doc.id) return
    const nodes = root.querySelectorAll('h1, h2, h3, h4, h5, h6')
    rendered.headings.forEach((heading, index) => {
      const element = nodes[index]
      if (element) element.id = heading.id
    })
  }, [rendered, doc.id])

  const navValue: DocsNavContextValue = {
    currentDocPath: doc.path,
    onNavigateDoc,
    onJumpHash,
    onOpenExample
  }

  return <DocsNavContext.Provider value={navValue}>
    <div ref={containerRef} className="docs-prose">
      {rendered && rendered.docId === doc.id && (
        <IntelligentMarkdown key={doc.id} session={rendered.session} markdown={docsMarkdownRoutes} />
      )}
    </div>
  </DocsNavContext.Provider>
}
