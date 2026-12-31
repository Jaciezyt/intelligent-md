import { defineComponent, h } from 'vue'
import { UCard } from './primitives.ts'

export const NuxtStyledTable = defineComponent({
  name: 'NuxtStyledTable',
  setup(_, { slots }) {
    return () => h('div', { class: 'imd-nuxt-table-wrap imd-nuxt-table-bordered' }, [
      h('table', { class: 'imd-nuxt-table' }, slots.default?.())
    ])
  }
})

export const NuxtMarkdownTable = defineComponent({
  name: 'NuxtMarkdownTable',
  setup(_, { slots }) {
    return () => h(UCard, {
      class: 'imd-nuxt-table-card',
      ui: { body: 'p-0 sm:p-0' }
    }, {
      default: () => h('div', { class: 'imd-nuxt-table-wrap' }, [
        h('table', { class: 'imd-nuxt-table' }, slots.default?.())
      ])
    })
  }
})
