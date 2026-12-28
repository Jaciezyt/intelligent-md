import { h, withDirectives, type Directive, type DirectiveBinding, type VNodeChild } from 'vue'
import { createTextAnimation } from './text-animation.ts'

export function blurIn() {
  const animate = createTextAnimation()
  if (!animate) return
  const cleanups = new WeakMap<HTMLElement, () => void>()
  const text = (el: HTMLElement, { value, oldValue }: DirectiveBinding<string>) => animate.text(el, value, oldValue)
  const reveal: Directive<HTMLElement> = {
    mounted(el) {
      cleanups.set(el, animate.reveal(el))
    },
    beforeUnmount(el) {
      cleanups.get(el)?.()
      cleanups.delete(el)
    }
  }
  return {
    text: ({ value }: { value: string }) => withDirectives(h('span'), [[text, value]]),
    math: ({ display, node }: { display: boolean; node: VNodeChild }) =>
      withDirectives(h(display ? 'div' : 'span', display ? { style: { minWidth: 0, maxWidth: '100%' } } : null, [node]), [[reveal]])
  }
}
