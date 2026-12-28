import { createElement as h, useLayoutEffect, useRef, type ReactNode } from 'react'

export type MathFormulaProps = {
  tex: string
  display?: boolean
}

type KatexRender = (tex: string, el: HTMLElement, options: Record<string, unknown>) => void

const katexOptions = (display: boolean) => ({
  displayMode: display,
  throwOnError: true,
  trust: false,
  strict: 'ignore',
  maxExpand: 500,
  maxSize: 20
})

let cachedRender: KatexRender | undefined
let loadingKatex: Promise<KatexRender> | undefined

function loadKatex(): Promise<KatexRender> {
  if (!loadingKatex) {
    loadingKatex = import('katex').then(mod => {
      cachedRender = mod.render as KatexRender
      return cachedRender
    }, error => {
      loadingKatex = undefined
      throw error
    })
  }
  return loadingKatex
}

// Only KaTeX owns the contents of this span. Raw model output always uses
// textContent, including the loading and failure paths.
export function MathFormula({ tex, display }: MathFormulaProps) {
  const root = useRef<HTMLSpanElement | null>(null)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    let current = true
    let observer: ResizeObserver | undefined
    const delimiter = display ? '$$' : '$'
    const raw = delimiter + tex + delimiter
    const apply = (render: KatexRender) => {
      try {
        render(tex, el, katexOptions(Boolean(display)))
        // KaTeX sub/superscripts can overhang their box by a fraction of a
        // pixel. Compare layout widths, not scrollWidth or the glyph bounds.
        const formula = el.firstElementChild
        if (!display && formula && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => {
            if (current) {
              el.toggleAttribute('data-wide', formula.getBoundingClientRect().width > el.getBoundingClientRect().width + 1)
            }
          })
          observer.observe(el)
          observer.observe(formula)
        }
      } catch {
        if (current) el.textContent = raw
      }
    }
    if (tex.length > 8192) {
      el.textContent = raw
    } else if (cachedRender) {
      apply(cachedRender)
    } else {
      el.textContent = raw
      void loadKatex().then(render => {
        if (current) apply(render)
      }, () => {
        if (current) el.textContent = raw
      })
    }
    return () => {
      current = false
      observer?.disconnect()
      el.removeAttribute('data-wide')
    }
  }, [tex, display])
  return h('span', { ref: root, className: display ? 'imd-equation' : 'imd-inline-math' })
}

// Plain string fields are never parsed as Markdown, HTML or nested components.
export function mathText(text: string): ReactNode {
  if (!text.includes('$')) return text
  const parts: ReactNode[] = []
  let offset = 0
  for (const match of text.matchAll(/(?<![\\$])\$(?![\s$])((?:\\[^\r\n]|[^$\\\r\n])+?)(?<!\s)\$/g)) {
    const start = match.index ?? 0
    if (start > offset) parts.push(text.slice(offset, start))
    parts.push(h(MathFormula, { key: start, tex: match[1] }))
    offset = start + match[0].length
  }
  if (!parts.length) return text
  if (offset < text.length) parts.push(text.slice(offset))
  return parts
}
