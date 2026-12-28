import './blur-in.css'

const interval = 1000 / 110
const maxDelay = 400
const maxTail = 256
const ancestorTags = new Set(['LI', 'BLOCKQUOTE', 'PRE', 'CODE'])

export type TextAnimation = {
  text(el: HTMLElement, value: string, oldValue?: string | null): void
  reveal(el: HTMLElement): () => void
}

function attachAnimation(el: HTMLElement, className: string, delay: number) {
  const done = (event?: Event) => {
    if (event && event.target !== el) return
    el.classList.remove(className)
    el.style.removeProperty('animation-delay')
    el.removeEventListener('animationend', done)
    el.removeEventListener('animationcancel', done)
  }
  el.style.animationDelay = delay + 'ms'
  el.classList.add(className)
  el.addEventListener('animationend', done)
  el.addEventListener('animationcancel', done)
  return () => done()
}

// One timeline per document, shared across paragraphs, inline formatting and math.
export function createTextAnimation(): TextAnimation | undefined {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches || !Intl.Segmenter) return
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const synced = new WeakSet<HTMLElement>()
  let next = 0

  function advance(steps = 1) {
    const now = performance.now()
    const delay = Math.max(0, next - now)
    // Accelerate through bursts without queuing a long replay behind the stream.
    next = now + delay + interval * steps * (1 - delay / maxDelay)
    return delay
  }

  function syncAncestors(el: HTMLElement, delay: number) {
    if (synced.has(el)) return
    synced.add(el)
    for (let node = el.parentElement; node && !node.classList.contains('intelligent-markdown'); node = node.parentElement) {
      if (synced.has(node)) break
      if (ancestorTags.has(node.tagName)) {
        synced.add(node)
        attachAnimation(node, 'stream-fade', delay)
      }
    }
  }

  function stagger(el: HTMLElement, segment: string) {
    const delay = advance()
    syncAncestors(el, delay)
    const char = document.createElement('span')
    char.className = 'stream-char'
    char.style.animationDelay = delay + 'ms'
    char.textContent = segment
    char.onanimationend = char.onanimationcancel = () => {
      char.replaceWith(segment)
      if (!el.childElementCount) el.normalize()
    }
    el.append(char)
  }

  function text(el: HTMLElement, value: string, oldValue?: string | null) {
    if (oldValue === value) return
    if (reduced.matches) {
      el.textContent = value
      return
    }
    // Retain in-flight characters when a stream appends to the same text node.
    const previous = oldValue ?? ''
    let start = previous.length
    const appended = value.startsWith(previous)
    if (!appended) {
      // Closing Markdown delimiters can shorten a previously visible text node.
      start = 0
      while (start < value.length && value[start] === previous[start]) start++
    }
    // Bound large pastes and avoid starting inside a combined character.
    start = Math.max(start, value.length - maxTail)
    const boundary = graphemes.segment(value).containing(start)
    if (boundary && boundary.index < start) start = boundary.index + boundary.segment.length
    if (!appended || start !== previous.length || el.childElementCount + value.length - start > maxTail) {
      el.textContent = value.slice(0, start)
    }
    for (const { segment } of graphemes.segment(value.slice(start))) {
      if (segment.trim()) stagger(el, segment)
      else el.append(segment)
    }
  }

  function reveal(el: HTMLElement) {
    if (reduced.matches) return () => {}
    const delay = advance(2)
    syncAncestors(el, delay)
    return attachAnimation(el, 'stream-char', delay)
  }

  return { text, reveal }
}
