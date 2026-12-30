import { createElement, type ChangeEvent, type ComponentProps } from 'react'
import { bindPresetContracts, enabled, type OptionalFeatures } from '@intelligent-md/preset-contract'
import { createAstraCodeBlock, type AstraCodeBlockOptions } from './code-block.ts'
import type { DialectsConfig } from '@intelligent-md/core'
import {
  definePreset,
  scopePreset,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'
import {
  AstraAlert,
  AstraCard,
  AstraCheckbox,
  AstraNumberField,
  AstraSelect,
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
  Slider,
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

export type AstraComponentName = keyof ReturnType<typeof buildComponents>
export type AstraOptionalFeature = 'nativeProps'

type AstraComponentOptions = {
  optional?: OptionalFeatures<AstraOptionalFeature>
  codeBlock?: AstraCodeBlockOptions
  skeletons?: boolean
}

export type AstraPresetOptions = PresetScopeOptions<AstraComponentName> & AstraComponentOptions & {
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  tableCard?: boolean
  labels?: Partial<AstraLabels>
}

function buildComponents(labels: AstraLabels, { skeletons, optional, codeBlock }: AstraComponentOptions) {
  const progress = skeletons ? AstraProgressSkeleton : undefined
  const field = skeletons ? AstraFieldSkeleton : undefined
  const choice = skeletons ? AstraChoiceSkeleton : undefined
  const checked = { props: { label: 'aria-label' }, events: { change: 'checkedChange' }, skeleton: choice }
  const value = { change: 'valueChange' }
  const text = { type: 'string' } as const

  function NumberField(props: Partial<ComponentProps<typeof AstraNumberField>>) {
    return createElement(AstraNumberField, {
      ...props,
      incrementLabel: props.incrementLabel ?? labels.increment,
      decrementLabel: props.decrementLabel ?? labels.decrement
    })
  }

  return bindPresetContracts({
    Card: { component: AstraCard, skeleton: false },
    CodeBlock: { component: createAstraCodeBlock(codeBlock), skeleton: false },
    Divider: { component: Separator, skeleton: false },
    Alert: { component: AstraAlert, skeleton: skeletons ? AstraAlertSkeleton : undefined },
    Badge: { component: Badge, skeleton: false },
    ProgressBar: { component: createAstraProgressBar(labels.progress), skeleton: progress, events: value },
    Meter: { component: createAstraMeter(labels.meter), skeleton: progress, events: value },
    Slider: { component: createAstraSlider(labels.value), skeleton: skeletons ? AstraSliderSkeleton : undefined, events: value },
    NumberField: { component: NumberField, skeleton: field, props: { label: 'aria-label' }, events: value },
    Select: { component: AstraSelect, skeleton: field, events: value },
    Checkbox: { component: AstraCheckbox, ...checked },
    Switch: { component: AstraSwitch, ...checked },
    Toggle: { component: Toggle, skeleton: choice, events: { change: 'pressedChange' } },
    TextField: {
      component: AstraTextField,
      skeleton: field,
      props: { label: 'aria-label' },
      events: { change: 'onChange' },
      decode: { change: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => event.target.value }
    },
    Button: { component: Button, events: { press: 'onClick' } }
  }, enabled(optional, 'nativeProps') ? {
    Card: { emphasis: { type: 'enum', values: ['plain', 'quiet', 'focus'] } },
    ProgressBar: { tone: { type: 'enum', values: ['ink', 'result'] } },
    NumberField: { incrementLabel: text, decrementLabel: text }
  } : {})
}

export function createAstraMarkdownRoutes(tableCard = true): MarkdownRoutes {
  return {
    hr: 'Divider',
    code: 'CodeBlock',
    checkbox: AstraTaskCheckbox,
    table: tableCard ? AstraTableCard : Table,
    thead: TableHeader,
    tbody: TableBody,
    tr: TableRow,
    th: AstraTableHead,
    td: AstraTableCell
  }
}

function buildKitUI(labels: AstraLabels) {
  function CompactNumberField(props: Partial<ComponentProps<typeof AstraNumberField>>) {
    return createElement(AstraNumberField, {
      ...props,
      size: props.size ?? 'sm',
      incrementLabel: props.incrementLabel ?? labels.increment,
      decrementLabel: props.decrementLabel ?? labels.decrement
    })
  }
  function CompactButton(props: ComponentProps<typeof Button>) {
    return createElement(Button, {
      ...props,
      variant: props.variant ?? 'secondary',
      size: props.size ?? 'sm'
    })
  }
  return {
    Text: 'strong',
    Slider: { component: Slider, props: { label: 'aria-label' }, events: { change: 'valueChange' } },
    NumberField: { component: CompactNumberField, props: { label: 'aria-label' }, events: { change: 'valueChange' } },
    Button: { component: CompactButton, events: { press: 'onClick' } }
  }
}

export const presetAstra = definePreset((options: AstraPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels: AstraLabels = { ...defaultAstraLabels, ...options.labels }
  const components = buildComponents(labels, options)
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
    ui: buildKitUI(labels),
    layouts: options.layouts ?? false
  }, options)
})

export {
  AstraAlert,
  AstraCard,
  AstraCheckbox,
  AstraNumberField,
  AstraSelect,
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
