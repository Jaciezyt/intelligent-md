import type { ChangeEvent } from 'react'
import type { DialectsConfig, Shape } from '@intelligent-md/core'
import {
  definePreset,
  scopePreset,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions,
  type Registration
} from '@intelligent-md/runtime'
import {
  AstraAlert,
  AstraCard,
  AstraCheckbox,
  AstraNumberField,
  AstraSwitch,
  AstraTableCard,
  AstraTableCell,
  AstraTableHead,
  AstraTaskCheckbox,
  AstraTextField,
  Badge,
  Button,
  createAstraMeter,
  createAstraProgressBar,
  createAstraSlider,
  defaultAstraLabels,
  Separator,
  Table,
  TableBody,
  TableHeader,
  TableRow,
  Toggle,
  type AstraLabels
} from './components.ts'
import {
  AstraAlertSkeleton,
  AstraChoiceSkeleton,
  AstraFieldSkeleton,
  AstraProgressSkeleton,
  AstraSliderSkeleton
} from './skeletons.ts'

export type AstraComponentName =
  | 'Card'
  | 'Alert'
  | 'Badge'
  | 'Divider'
  | 'ProgressBar'
  | 'Meter'
  | 'Slider'
  | 'NumberField'
  | 'Checkbox'
  | 'Switch'
  | 'Toggle'
  | 'TextField'
  | 'Button'

export type AstraPresetOptions = PresetScopeOptions<AstraComponentName> & {
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  skeletons?: boolean
  tableCard?: boolean
  labels?: Partial<AstraLabels>
}

const text = { type: 'string' } as const
const tone = { type: 'enum', values: ['neutral', 'success', 'danger', 'info'] } as const
const flag = { type: 'boolean', default: false } as const
const number = { type: 'number', default: 0 } as const
const percentage = { ...number, min: 0, max: 100 }
const range = {
  label: text,
  min: number,
  max: { ...number, default: 100 },
  step: { ...number, min: 0.001, default: 1 }
}

function model(
  prop: string,
  shape: Shape,
  props: Record<string, Shape>,
  content: 'none' | 'inline' = 'none',
  preview?: Registration['preview']
) {
  return {
    ...(preview !== undefined ? { preview } : {}),
    contract: {
      content,
      props: { [prop]: shape, ...props },
      model: { prop, event: 'change' },
      events: { change: shape }
    },
    events: { change: prop + 'Change' }
  }
}

function buildDisplayComponents(labels: AstraLabels, skeletons: boolean) {
  const progressSkel = skeletons ? AstraProgressSkeleton : undefined
  return {
    Card: {
      component: AstraCard,
      preview: { partial: true, require: ['title'] },
      skeleton: false,
      contract: {
        content: 'blocks',
        props: { title: text, emphasis: { type: 'enum', values: ['plain', 'quiet', 'focus'] } }
      }
    },
    Alert: {
      component: AstraAlert,
      preview: { partial: true, require: ['title'] },
      ...(skeletons ? { skeleton: AstraAlertSkeleton } : {}),
      contract: { content: 'inline', props: { title: text, tone } }
    },
    Badge: {
      component: Badge,
      skeleton: false,
      contract: { content: 'inline', props: { tone, variant: { type: 'enum', values: ['soft', 'outline'] } } }
    },
    Divider: {
      component: Separator,
      skeleton: false,
      contract: { content: 'none', props: {} }
    },
    ProgressBar: {
      component: createAstraProgressBar(labels.progress),
      ...(progressSkel ? { skeleton: progressSkel } : {}),
      ...model(
        'value',
        percentage,
        { label: text, tone: { type: 'enum', values: ['ink', 'result'] } },
        'none',
        { partial: true, require: ['label'] }
      )
    },
    Meter: {
      component: createAstraMeter(labels.meter),
      ...(progressSkel ? { skeleton: progressSkel } : {}),
      ...model('value', percentage, { label: text }, 'none', { partial: true, require: ['label'] })
    }
  } satisfies Record<string, ExplicitRegistration>
}

function buildInputComponents(labels: AstraLabels, skeletons: boolean) {
  const check = model('checked', flag, {}, 'inline')
  const sliderSkel = skeletons ? AstraSliderSkeleton : undefined
  const fieldSkel = skeletons ? AstraFieldSkeleton : undefined
  const choiceSkel = skeletons ? AstraChoiceSkeleton : undefined
  return {
    Slider: {
      component: createAstraSlider(labels.value),
      ...(sliderSkel ? { skeleton: sliderSkel } : {}),
      ...model('value', number, range, 'none', { partial: true, require: ['label'] })
    },
    NumberField: {
      component: AstraNumberField,
      ...(fieldSkel ? { skeleton: fieldSkel } : {}),
      ...model('value', number, {
        ...range,
        incrementLabel: { ...text, default: labels.increment },
        decrementLabel: { ...text, default: labels.decrement }
      }, 'none', { partial: true, require: ['label'] }),
      props: { label: 'aria-label' }
    },
    Checkbox: { ...check, ...(choiceSkel ? { skeleton: choiceSkel } : {}), component: AstraCheckbox },
    Switch: { ...check, ...(choiceSkel ? { skeleton: choiceSkel } : {}), component: AstraSwitch },
    Toggle: { component: Toggle, ...(choiceSkel ? { skeleton: choiceSkel } : {}), ...model('pressed', flag, {}, 'inline') },
    TextField: {
      component: AstraTextField,
      ...(fieldSkel ? { skeleton: fieldSkel } : {}),
      ...model('value', { ...text, default: '' }, { label: text, placeholder: text, multiline: flag }, 'none', 'partial'),
      props: { label: 'aria-label' },
      events: { change: 'onChange' },
      decode: { change: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => event.target.value }
    },
    Button: {
      component: Button,
      contract: {
        content: 'inline',
        props: { variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' } },
        events: { press: { type: 'object', fields: {} } }
      },
      events: { press: 'onClick' }
    }
  } satisfies Record<string, ExplicitRegistration>
}

export function createAstraMarkdownRoutes(tableCard = true): MarkdownRoutes {
  return {
    hr: 'Divider',
    checkbox: AstraTaskCheckbox,
    table: tableCard ? AstraTableCard : Table,
    thead: TableHeader,
    tbody: TableBody,
    tr: TableRow,
    th: AstraTableHead,
    td: AstraTableCell
  }
}

export const presetAstra = definePreset((options: AstraPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels: AstraLabels = { ...defaultAstraLabels, ...options.labels }
  const skeletons = options.skeletons ?? false
  const components: Record<string, ExplicitRegistration> = {
    ...buildDisplayComponents(labels, skeletons),
    ...buildInputComponents(labels, skeletons)
  }
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createAstraMarkdownRoutes(options.tableCard ?? true),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-astra',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: { Text: 'strong' },
    layouts: options.layouts ?? false
  }, options)
})

export {
  AstraAlert,
  AstraCard,
  AstraCheckbox,
  AstraNumberField,
  AstraSwitch,
  AstraTableCard,
  AstraTableCell,
  AstraTableHead,
  AstraTaskCheckbox,
  AstraTextField,
  defaultAstraLabels,
  type AstraLabels
} from './components.ts'
export {
  AstraAlertSkeleton,
  AstraChoiceSkeleton,
  AstraFieldSkeleton,
  AstraProgressSkeleton,
  AstraSliderSkeleton
} from './skeletons.ts'
