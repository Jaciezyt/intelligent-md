import { Button } from '@astrafoundry/design/ui'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import { zhAstraLabels, zhCodeLabels, zhPlotLabels } from '../shared/preset-labels.ts'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import type { Locale } from '../shared/i18n.ts'

const number = { type: 'number', default: 0 } as const

// Playground-specific numeric target button for the reading-plan bind demo.
const demoButton: Registration = {
  component: Button,
  contract: {
    content: 'inline',
    props: {
      value: number,
      target: number,
      variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' }
    },
    model: { prop: 'value', event: 'change' },
    events: { change: number }
  },
  props: { value: 'data-current', target: 'value' },
  events: { change: 'onClick' },
  decode: { change: (event: { currentTarget: HTMLButtonElement }) => Number(event.currentTarget.value) }
}

export function createAstraRuntime(locale: Locale = 'zh') {
  const isZh = locale === 'zh'
  return createIntelligentMD({
    presets: [
      presetAstra({ optional: true, ...(isZh ? { labels: zhAstraLabels, codeBlock: { labels: zhCodeLabels } } : {}) }),
      presetFunctionPlot(isZh ? { labels: zhPlotLabels } : {})
    ],
    components: { SetValueButton: demoButton }
  })
}
