import { defineComponent, h, type PropType } from 'vue'
import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElCol,
  ElDivider,
  ElImage,
  ElInput,
  ElProgress,
  ElRate,
  ElRow,
  ElSlider,
  ElStatistic,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTimeline,
  ElTimelineItem
} from 'element-plus'
import { createIntelligentMD, type MarkdownTableData, type Registration } from '@intelligent-md/runtime'
import type { Shape } from '@intelligent-md/core'
import { assets } from '../shared/media.ts'
import { charts, interval, viewport } from './charts.ts'
import {
  AlertSkeleton,
  ButtonSkeleton,
  CheckboxSkeleton,
  ImageSkeleton,
  InputSkeleton,
  ProgressSkeleton,
  RateSkeleton,
  SliderSkeleton,
  StatisticSkeleton,
  SwitchSkeleton
} from './skeletons.ts'

const image = { type: 'enum', values: Object.keys(assets) } as const
const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const tone = { type: 'enum', values: ['primary', 'success', 'warning', 'danger', 'info'] } as const
const percentage = { type: 'number', min: 0, max: 100, default: 0 } as const

// Map the document's change event directly to the library's v-model event.
function input(component: object, modelValue: Shape, props: Record<string, Shape>, content: 'none' | 'inline' = 'none'): Registration {
  return {
    component,
    contract: {
      content,
      props: { modelValue, ariaLabel: text, ...props },
      model: { prop: 'modelValue', event: 'change' },
      events: { change: modelValue }
    },
    events: { change: 'update:modelValue' }
  }
}

const components = {
  ...charts,
  ElRow: {
    component: ElRow,
    preview: true,
    skeleton: false,
    contract: { content: 'blocks', props: { gutter: { type: 'integer', min: 0, max: 32 } } }
  },
  ElCol: {
    component: ElCol,
    preview: true,
    skeleton: false,
    contract: { content: 'blocks', props: { span: { type: 'integer', min: 1, max: 24 } } }
  },
  ElDivider: { component: ElDivider, preview: true, skeleton: false, contract: { content: 'none', props: {} } },
  ElImage: {
    component: ElImage,
    preview: { partial: true, require: ['src'] },
    skeleton: ImageSkeleton,
    contract: {
      content: 'none',
      props: {
        src: { ...image, required: true },
        alt: text,
        fit: { type: 'enum', values: ['cover', 'contain'], default: 'contain' },
        previewSrcList: { type: 'array', items: image, maxLength: image.values.length },
        initialIndex: { type: 'integer', min: 0, max: image.values.length - 1 },
        previewTeleported: { type: 'boolean', default: true }
      }
    },
    encode: {
      src: (key: string) => assets[key].src,
      previewSrcList: (keys: string[]) => keys.map(key => assets[key].src)
    }
  },
  ElMapSlider: {
    ...input(ElSlider, viewport, {
      min: { type: 'enum', values: [0], default: 0 },
      max: { type: 'enum', values: [18], default: 18 },
      showInput: flag
    }),
    skeleton: SliderSkeleton,
    encode: { modelValue: (view: { zoom: number }) => view.zoom },
    decode: { change: (zoom: number) => ({ zoom }) }
  },
  ElLocateButton: {
    component: ElButton,
    skeleton: ButtonSkeleton,
    contract: {
      content: 'inline',
      props: { type: tone, value: { type: 'integer', min: 0, max: 18, default: 14 }, view: viewport },
      model: { prop: 'view', event: 'change' },
      events: { change: viewport }
    },
    props: { view: 'data-zoom' },
    encode: { view: (view: { zoom: number }) => view.zoom },
    events: { change: 'click' },
    // A new locate request should recenter even after panning at the same zoom.
    decode: { change: (event: MouseEvent) => ({ zoom: Number((event.currentTarget as HTMLButtonElement).value), locate: event.timeStamp }) }
  },
  ElCard: {
    component: ElCard,
    preview: { partial: true, require: ['header'] },
    skeleton: false,
    contract: {
      content: 'blocks',
      props: { header: text, footer: text, shadow: { type: 'enum', values: ['never', 'hover', 'always'], default: 'never' } }
    }
  },
  ElAlert: {
    component: ElAlert,
    preview: { partial: true, require: ['title'] },
    skeleton: AlertSkeleton,
    contract: {
      content: 'none',
      props: {
        title: { ...text, required: true },
        description: text,
        type: { type: 'enum', values: ['success', 'info', 'warning', 'error'] },
        showIcon: { type: 'boolean', default: true },
        closable: flag
      }
    }
  },
  ElTag: {
    component: ElTag,
    preview: true,
    skeleton: false,
    contract: { content: 'inline', props: { type: tone, round: flag } }
  },
  ElStatistic: {
    component: ElStatistic,
    preview: { partial: true, require: ['value'] },
    skeleton: StatisticSkeleton,
    contract: {
      content: 'none',
      props: {
        title: text,
        value: { type: 'number', required: true },
        prefix: text,
        suffix: text,
        precision: { type: 'integer', min: 0, max: 6 },
        tone
      }
    },
    props: { tone: 'valueStyle' },
    encode: { tone: (type: string) => ({ color: 'var(--el-color-' + type + ')' }) }
  },
  ElTimeline: { component: ElTimeline, preview: true, skeleton: false, contract: { content: 'blocks', props: {} } },
  ElTimelineItem: {
    component: ElTimelineItem,
    preview: true,
    skeleton: false,
    contract: { content: 'blocks', props: { timestamp: text, type: tone, hollow: flag } }
  },
  ElProgress: {
    component: ElProgress,
    skeleton: ProgressSkeleton,
    contract: {
      content: 'none',
      props: {
        percentage,
        type: { type: 'enum', values: ['line', 'circle', 'dashboard'] },
        status: { type: 'enum', values: ['success', 'warning', 'exception'] },
        strokeWidth: { type: 'integer', min: 1, max: 24 }
      },
      // A read-only participant in bind. Only the input writes the shared value.
      model: { prop: 'percentage', event: 'change' },
      events: { change: percentage }
    }
  },
  ElSlider: {
    ...input(ElSlider, { type: 'number', default: 0 }, {
      min: { type: 'number', default: 0 },
      max: { type: 'number', default: 100 },
      step: { type: 'number', min: 0.001, default: 1 },
      showInput: flag
    }),
    skeleton: SliderSkeleton
  },
  ElRangeSlider: {
    ...input(ElSlider, interval, {
      range: { type: 'enum', values: [true], default: true },
      min: { type: 'enum', values: [0], default: 0 },
      max: { type: 'enum', values: [8], default: 8 },
      step: { type: 'number', min: 0.01, max: 1, default: 0.1 },
      rangeStartLabel: text,
      rangeEndLabel: text
    }),
    skeleton: SliderSkeleton
  },
  ElCheckbox: { ...input(ElCheckbox, flag, {}, 'inline'), preview: false, skeleton: CheckboxSkeleton },
  ElSwitch: { ...input(ElSwitch, flag, { activeText: text, inactiveText: text }), skeleton: SwitchSkeleton },
  ElRate: { ...input(ElRate, { type: 'integer', min: 0, max: 5, default: 0 }, { showScore: flag }), skeleton: RateSkeleton },
  ElInput: {
    ...input(ElInput, { ...text, default: '' }, {
      placeholder: text,
      type: { type: 'enum', values: ['text', 'textarea'] }
    }),
    skeleton: InputSkeleton
  }
} satisfies Record<string, Registration>

const ElementMarkdownTable = defineComponent({
  name: 'ElementMarkdownTable',
  props: {
    columns: { type: Array as PropType<readonly string[]>, default: () => [] },
    data: { type: Array as PropType<readonly Record<string, string>[]>, default: () => [] }
  },
  setup(props) {
    return () => h(ElTable, { data: props.data as Record<string, string>[], border: true, stripe: true, style: { width: '100%' } }, () =>
      props.columns.map((col, idx) => h(ElTableColumn, { key: col || idx, prop: col || `col${idx + 1}`, label: col })))
  }
})

export const runtime = createIntelligentMD({
  layouts: false,
  components,
  markdown: {
    hr: 'ElDivider',
    img: 'ElImage',
    table: {
      component: ElementMarkdownTable,
      mapProps: raw => {
        const table = raw as MarkdownTableData
        return { columns: table.headers, data: table.records }
      }
    }
  }
})
