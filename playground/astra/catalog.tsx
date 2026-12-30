import { Button } from '@astrafoundry/design/ui'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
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

const zhLabels = {
  value: '数值',
  progress: '进度',
  meter: '用量',
  increment: '增加',
  decrement: '减少',
  parameter: (name: string) => '系数 ' + name,
  parameterInput: (name: string) => '输入系数 ' + name
}

const zhCodeLabels = {
  writing: '编写中',
  ready: '就绪',
  copy: '复制代码',
  copied: '已复制'
}

export function createAstraRuntime(locale: Locale = 'zh') {
  const isZh = locale === 'zh'
  return createIntelligentMD({
    presets: [
      presetAstra(isZh ? { labels: zhLabels } : {}),
      presetAstraCodeBlock(isZh ? { labels: zhCodeLabels } : {}),
      presetAstraFunctionPlot(isZh ? { labels: zhLabels } : {})
    ],
    components: { Button: demoButton }
  })
}
