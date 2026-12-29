import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { createHighlighterCore, type HighlighterCore, type LanguageInput } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

const LIGHT_THEME = 'vitesse-light'
const DARK_THEME = 'vitesse-dark'

type HighlightToken = {
  content: string
  light?: string
  dark?: string
  italic?: boolean
  bold?: boolean
}

type HighlightLine = readonly HighlightToken[]

const langLoaders: Record<string, () => Promise<{ default: LanguageInput }>> = {
  typescript: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  vue: () => import('shiki/langs/vue.mjs'),
  mdx: () => import('shiki/langs/mdx.mjs'),
  mdc: () => import('shiki/langs/mdc.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  dotenv: () => import('shiki/langs/dotenv.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs')
}

const langAliases: Record<string, string> = {
  ts: 'typescript',
  js: 'typescript',
  javascript: 'typescript',
  jsx: 'tsx',
  sh: 'shellscript',
  bash: 'shellscript',
  shell: 'shellscript',
  zsh: 'shellscript',
  env: 'dotenv',
  md: 'markdown'
}

function normalizeLang(raw?: string): string | undefined {
  if (!raw) return undefined
  const key = raw.trim().toLowerCase()
  const resolved = langAliases[key] ?? key
  return Object.hasOwn(langLoaders, resolved) ? resolved : undefined
}

let highlighterPromise: Promise<HighlighterCore> | null = null
const loadedLangs = new Map<string, Promise<void>>()
const tokenCache = new Map<string, readonly HighlightLine[]>()

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = Promise.all([
      import('shiki/themes/vitesse-light.mjs'),
      import('shiki/themes/vitesse-dark.mjs')
    ]).then(([light, dark]) => createHighlighterCore({
      themes: [light.default, dark.default],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true })
    }))
  }
  return highlighterPromise
}

async function ensureLanguage(hl: HighlighterCore, lang: string): Promise<void> {
  let pending = loadedLangs.get(lang)
  if (!pending) {
    const loader = langLoaders[lang]
    pending = loader().then(mod => hl.loadLanguage(mod.default))
    loadedLangs.set(lang, pending)
  }
  await pending
}

async function tokenizeCode(code: string, lang: string): Promise<readonly HighlightLine[]> {
  const key = `${lang}\0${code}`
  const cached = tokenCache.get(key)
  if (cached) return cached
  const hl = await getHighlighter()
  await ensureLanguage(hl, lang)
  const rawLines = hl.codeToTokensWithThemes(code, {
    lang,
    themes: { light: LIGHT_THEME, dark: DARK_THEME }
  })
  const lines: HighlightLine[] = rawLines.map(line => line.map(token => {
    const style = token.variants.light?.fontStyle ?? token.variants.dark?.fontStyle ?? 0
    return {
      content: token.content,
      light: token.variants.light?.color,
      dark: token.variants.dark?.color,
      italic: (style & 1) !== 0,
      bold: (style & 2) !== 0
    }
  }))
  tokenCache.set(key, lines)
  return lines
}

function tokenStyle(token: HighlightToken): CSSProperties {
  return {
    '--hl-light': token.light ?? 'inherit',
    '--hl-dark': token.dark ?? token.light ?? 'inherit',
    ...(token.italic ? { fontStyle: 'italic' } : {}),
    ...(token.bold ? { fontWeight: 600 } : {})
  } as CSSProperties
}

export function HighlightedCode({
  code,
  lang,
  className
}: {
  code: string
  lang?: string
  className?: string
}) {
  const normalized = normalizeLang(lang)
  const cacheKey = normalized ? `${normalized}\0${code}` : ''
  const [state, setState] = useState<{ key: string; lines: readonly HighlightLine[] } | null>(() => {
    const hit = cacheKey ? tokenCache.get(cacheKey) : undefined
    return hit ? { key: cacheKey, lines: hit } : null
  })

  useEffect(() => {
    if (!normalized) return
    const cached = tokenCache.get(cacheKey)
    if (cached) {
      setState({ key: cacheKey, lines: cached })
      return
    }
    let cancelled = false
    void tokenizeCode(code, normalized).then(lines => {
      if (!cancelled) setState({ key: cacheKey, lines })
    }).catch(() => { /* Keep plain-text fallback when grammar fails to load. */ })
    return () => {
      cancelled = true
    }
  }, [code, normalized, cacheKey])

  const lines = state?.key === cacheKey ? state.lines : null

  return <pre className={className} data-highlighted={lines ? 'true' : undefined}>
    <code>
      {lines ? lines.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {line.map((token, tokenIndex) => (
            <span key={tokenIndex} className="hl-token" style={tokenStyle(token)}>
              {token.content}
            </span>
          ))}
          {lineIndex < lines.length - 1 ? '\n' : null}
        </Fragment>
      )) : code}
    </code>
  </pre>
}
