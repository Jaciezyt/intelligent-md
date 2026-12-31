import { createApp, h } from 'vue'
import ui from '@nuxt/ui/vue-plugin'
import UApp from '@nuxt/ui/components/App.vue'
import { createIntelligentMD, type Runtime } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetNuxtUICharts } from '@intelligent-md/preset-nuxt-ui/charts'
import '@intelligent-md/vue/math.css'
import '../nuxt-ui/nuxt.css'
import '@intelligent-md/preset-nuxt-ui/style.css'
import type { Locale } from '../shared/i18n.ts'
import { zhChartLabels, zhNuxtUILabels } from '../shared/preset-labels.ts'
import type { ChartEngineAdapter } from './mount-element.ts'

const cache = new Map<Locale, Runtime>()

export const nuxtChartsAdapter: ChartEngineAdapter = {
  runtime(locale) {
    let rt = cache.get(locale)
    if (!rt) {
      rt = createIntelligentMD({
        presets: [
          presetNuxtUI({
            layouts: true,
            ...(locale === 'zh' ? { labels: zhNuxtUILabels } : {})
          }),
          presetNuxtUICharts({
            skeletons: true,
            ...(locale === 'zh' ? { labels: zhChartLabels } : {})
          })
        ]
      })
      cache.set(locale, rt)
    }
    return rt
  },
  mount(host, session) {
    const app = createApp({
      render: () => h(UApp, { toaster: null }, { default: () => h(IntelligentMarkdown, { session }) })
    })
    app.use(ui)
    app.mount(host)
    return () => app.unmount()
  }
}
