import { createIntelligentMD, type Runtime } from '@intelligent-md/runtime'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetNuxtUICharts } from '@intelligent-md/preset-nuxt-ui/charts'
import type { Locale } from '../shared/i18n.ts'
import { zhChartLabels, zhNuxtUILabels, zhPlotLabels } from '../shared/preset-labels.ts'

const runtimes = new Map<Locale, Runtime>()

export function getNuxtUIRuntime(locale: Locale = 'zh'): Runtime {
  let cached = runtimes.get(locale)
  if (!cached) {
    const isZh = locale === 'zh'
    cached = createIntelligentMD({
      presets: [
        presetNuxtUI({
          optional: true,
          layouts: true,
          skeletons: true,
          ...(isZh ? { labels: zhNuxtUILabels } : {})
        }),
        presetNuxtUICharts({
          skeletons: true,
          ...(isZh ? { labels: zhChartLabels } : {})
        }),
        presetFunctionPlot(isZh ? { labels: zhPlotLabels } : {})
      ]
    })
    runtimes.set(locale, cached)
  }
  return cached
}
