import { createApp, h } from 'vue'
import { createIntelligentMD, type Runtime, type Session } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'
import type { Locale } from '../shared/i18n.ts'
import { zhChartLabels } from '../shared/preset-labels.ts'

export type ChartEngineAdapter = {
  runtime: (locale: Locale) => Runtime
  mount: (host: HTMLElement, session: Session, theme: 'light' | 'dark') => () => void
}

const cache = new Map<Locale, Runtime>()

export const elementChartsAdapter: ChartEngineAdapter = {
  runtime(locale) {
    let rt = cache.get(locale)
    if (!rt) {
      rt = createIntelligentMD({
        presets: [
          presetElementPlus({ layouts: true }),
          presetElementPlusCharts({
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
    const app = createApp({ render: () => h(IntelligentMarkdown, { session }) })
    app.mount(host)
    return () => app.unmount()
  }
}
