import { defineComponent, h } from 'vue'

let seq = 0

export const BrandLogo = defineComponent({
  name: 'BrandLogo',
  props: {
    size: { type: Number, default: 22 }
  },
  setup(props) {
    const maskId = `imd-logo-${++seq}`
    return () => h('svg', {
      width: props.size,
      height: props.size,
      viewBox: '0 0 24 24',
      fill: 'none',
      'aria-hidden': 'true',
      style: { display: 'block', flex: 'none' }
    }, [
      h('defs', [
        h('mask', { id: maskId }, [
          h('rect', { x: 0, y: 0, width: 24, height: 24, fill: 'white' }),
          h('circle', { cx: 8.15, cy: 7.65, r: 1.35, fill: 'black' }),
          h('path', { d: 'M8.15 11.35v5.1', stroke: 'black', 'stroke-width': 2.15, 'stroke-linecap': 'round' }),
          h('path', {
            d: 'M14.95 7.25v9.15M12.2 13.75l2.75 2.75 2.75-2.75',
            stroke: 'black',
            'stroke-width': 2.05,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round'
          })
        ])
      ]),
      h('rect', { x: 1.5, y: 1.5, width: 21, height: 21, rx: 6, fill: 'currentColor', mask: `url(#${maskId})` })
    ])
  }
})
