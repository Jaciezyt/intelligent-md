import { presetFunctionPlot } from '@intelligent-md/function-plot'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { createIntelligentMD } from '@intelligent-md/runtime'
import type { Locale } from '../shared/i18n.ts'
import { assets } from '../shared/media.ts'
import { zhPlotLabels } from '../shared/preset-labels.ts'

const zhLabels = {
  image: '图片加载中',
  alert: '提示加载中',
  statistic: '指标加载中',
  progress: '进度加载中',
  slider: '滑块加载中',
  rate: '评分加载中',
  input: '输入框加载中',
  switch: '开关加载中',
  checkbox: '选项加载中',
  button: '按钮加载中'
}

export function createElementRuntime(locale: Locale = 'zh') {
  const isZh = locale === 'zh'
  return createIntelligentMD({
    presets: [
      presetElementPlus({
        optional: true,
        layouts: true,
        images: {
          keys: Object.keys(assets),
          resolve: key => assets[key].src
        },
        ...(isZh ? { labels: zhLabels } : {})
      }),
      presetFunctionPlot(isZh ? { labels: zhPlotLabels } : {})
    ]
  })
}

const runtimes: Partial<Record<Locale, ReturnType<typeof createElementRuntime>>> = {}

export function getElementRuntime(locale: Locale = 'zh') {
  let cached = runtimes[locale]
  if (!cached) {
    cached = createElementRuntime(locale)
    runtimes[locale] = cached
  }
  return cached
}

export const runtime = getElementRuntime('zh')
