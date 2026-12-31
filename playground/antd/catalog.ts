import { createIntelligentMD, type Runtime } from '@intelligent-md/runtime'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetAntDesignCharts } from '@intelligent-md/preset-ant-design/charts'
import type { Locale } from '../shared/i18n.ts'
import { assets, names, type ImageKey } from '../shared/media.ts'
import { zhAntDesignLabels, zhChartLabels, zhPlotLabels } from '../shared/preset-labels.ts'

const imageKeys = Object.keys(names) as ImageKey[]
const runtimes = new Map<Locale, Runtime>()

export function getAntdRuntime(locale: Locale = 'zh'): Runtime {
  let cached = runtimes.get(locale)
  if (!cached) {
    const isZh = locale === 'zh'
    cached = createIntelligentMD({
      presets: [
        presetAntDesign({
          optional: true,
          layouts: true,
          skeletons: true,
          images: { keys: imageKeys, resolve: key => assets[key as ImageKey].src },
          ...(isZh ? { labels: zhAntDesignLabels } : {})
        }),
        presetAntDesignCharts({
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
