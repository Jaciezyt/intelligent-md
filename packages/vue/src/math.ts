import { defineComponent, h, ref, watch, type VNodeChild } from 'vue'

// Only KaTeX owns the contents of this span. Raw model output always uses
// textContent, including the loading and failure paths.
export const MathFormula = defineComponent({
  name: 'MathFormula',
  props: { tex: { type: String, required: true }, display: Boolean },
  setup(props) {
    const root = ref<HTMLElement>()
    watch([root, () => props.tex, () => props.display], async ([el, tex, display], _, cleanup) => {
      if (!el) return
      let current = true
      let observer: ResizeObserver | undefined
      cleanup(() => {
        current = false
        observer?.disconnect()
        el.removeAttribute('data-wide')
      })
      const delimiter = display ? '$$' : '$'
      const raw = delimiter + tex + delimiter
      el.textContent = raw
      if (tex.length > 8192) return
      try {
        const { render } = await import('katex')
        if (!current) return
        render(tex, el, { displayMode: display, throwOnError: true, trust: false,
          strict: 'ignore', maxExpand: 500, maxSize: 20 })
        // KaTeX sub/superscripts can overhang their box by a fraction of a
        // pixel. Compare layout widths, not scrollWidth or the glyph bounds.
        const formula = el.firstElementChild
        if (!display && formula && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => {
            if (current) el.toggleAttribute('data-wide', formula.getBoundingClientRect().width > el.getBoundingClientRect().width + 1)
          })
          observer.observe(el)
          observer.observe(formula)
        }
      } catch {
        if (current) el.textContent = raw
      }
    }, { flush: 'post' })
    return () => h('span', { ref: root, class: props.display ? 'imd-equation' : 'imd-inline-math' })
  }
})

// Plain string fields are never parsed as Markdown, HTML or nested components.
export function mathText(text: string): VNodeChild {
  if (!text.includes('$')) return text
  const parts: VNodeChild[] = []
  let offset = 0
  for (const match of text.matchAll(/(?<![\\$])\$(?![\s$])((?:\\[^\r\n]|[^$\\\r\n])+?)(?<!\s)\$/g)) {
    parts.push(text.slice(offset, match.index), h(MathFormula, { tex: match[1] }))
    offset = match.index + match[0].length
  }
  parts.push(text.slice(offset))
  return parts
}
