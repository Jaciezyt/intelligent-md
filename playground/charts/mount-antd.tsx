import { createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider, theme as antdTheme } from 'antd'
import { createIntelligentMD, type Runtime } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetAntDesignCharts } from '@intelligent-md/preset-ant-design/charts'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-ant-design/style.css'
import type { Locale } from '../shared/i18n.ts'
import { zhAntDesignLabels, zhChartLabels } from '../shared/preset-labels.ts'
import type { ChartEngineAdapter } from './mount-element.ts'

const cache = new Map<Locale, Runtime>()

export const antdChartsAdapter: ChartEngineAdapter = {
  runtime(locale) {
    let rt = cache.get(locale)
    if (!rt) {
      rt = createIntelligentMD({
        presets: [
          presetAntDesign({
            layouts: true,
            ...(locale === 'zh' ? { labels: zhAntDesignLabels } : {})
          }),
          presetAntDesignCharts({
            skeletons: true,
            ...(locale === 'zh' ? { labels: zhChartLabels } : {})
          })
        ]
      })
      cache.set(locale, rt)
    }
    return rt
  },
  mount(host, session, theme) {
    const root = createRoot(host)
    root.render(h(ConfigProvider, {
      theme: { algorithm: theme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm }
    }, h(IntelligentMarkdown, { session })))
    return () => root.unmount()
  }
}
