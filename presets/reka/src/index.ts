import {
  definePreset,
  scopePreset,
  type DialectsConfig,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'
import {
  createRekaProgressBarView,
  createRekaSliderView,
  defaultRekaLabels,
  RekaAccordionItemView,
  RekaAccordionView,
  RekaButtonView,
  RekaCardView,
  RekaCheckboxView,
  RekaDividerView,
  RekaMarkdownTable,
  RekaSwitchView,
  RekaTaskCheckbox,
  RekaToggleView,
  type RekaLabels
} from './primitives.ts'

export type RekaComponentName =
  | 'Card'
  | 'Button'
  | 'Slider'
  | 'ProgressBar'
  | 'Checkbox'
  | 'Switch'
  | 'Toggle'
  | 'Divider'
  | 'Accordion'
  | 'AccordionItem'

export type RekaPresetOptions = PresetScopeOptions<RekaComponentName> & {
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  labels?: Partial<RekaLabels>
}

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const percentage = { type: 'number', min: 0, max: 100, default: 0 } as const

function booleanControl(component: object, prop: 'checked' | 'pressed'): ExplicitRegistration {
  return {
    component,
    contract: {
      content: 'inline',
      props: { [prop]: flag },
      model: { prop, event: 'change' },
      events: { change: flag }
    },
    events: { change: 'update:' + prop }
  }
}

export function createRekaSliderRegistration(defaultLabel = defaultRekaLabels.value): ExplicitRegistration {
  return {
    component: createRekaSliderView(defaultLabel),
    contract: {
      content: 'none',
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'number' } },
      props: {
        value: { type: 'number', default: 0 },
        label: text,
        min: { type: 'number', default: 0 },
        max: { type: 'number', default: 100 },
        step: { type: 'number', default: 1 }
      }
    },
    props: { value: 'modelValue' },
    events: { change: 'update:modelValue' },
    encode: { value: (n: number) => [n] },
    decode: {
      change(xs: unknown): number {
        if (!Array.isArray(xs) || xs.length !== 1 || !Number.isFinite(xs[0])) {
          throw new TypeError('Expected one finite number')
        }
        return xs[0]
      }
    }
  }
}

function buildRekaComponents(labels: RekaLabels): Record<RekaComponentName, ExplicitRegistration> {
  return {
    Slider: createRekaSliderRegistration(labels.value),
    Button: {
      component: RekaButtonView,
      contract: {
        content: 'inline',
        props: { variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' } },
        events: { press: { type: 'object', fields: {} } }
      },
      events: { press: 'click' }
    },
    Card: {
      component: RekaCardView,
      preview: 'partial',
      contract: { content: 'blocks', props: { title: text } }
    },
    ProgressBar: {
      component: createRekaProgressBarView(labels.progress),
      preview: { partial: true, require: ['label'] },
      contract: {
        content: 'none',
        props: { label: text, value: percentage },
        model: { prop: 'value', event: 'change' },
        events: { change: percentage }
      }
    },
    Checkbox: booleanControl(RekaCheckboxView, 'checked'),
    Switch: booleanControl(RekaSwitchView, 'checked'),
    Toggle: booleanControl(RekaToggleView, 'pressed'),
    Divider: {
      component: RekaDividerView,
      preview: true,
      skeleton: false,
      contract: { content: 'none', props: {} }
    },
    Accordion: {
      component: RekaAccordionView,
      preview: true,
      skeleton: false,
      contract: { content: 'blocks', props: { defaultOpen: text } }
    },
    AccordionItem: {
      component: RekaAccordionItemView,
      preview: true,
      skeleton: false,
      contract: {
        content: 'blocks',
        props: {
          value: { type: 'string', required: true },
          title: { type: 'string', required: true }
        }
      }
    }
  }
}

export function createRekaMarkdownRoutes(): MarkdownRoutes {
  return {
    hr: 'Divider',
    checkbox: RekaTaskCheckbox,
    table: RekaMarkdownTable
  }
}

export const presetReka = definePreset((options: RekaPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const labels: RekaLabels = { ...defaultRekaLabels, ...options.labels }
  const components: Record<string, ExplicitRegistration> = buildRekaComponents(labels)
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createRekaMarkdownRoutes(),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-reka',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: { Text: 'span' },
    layouts: options.layouts ?? true
  }, options)
})

export {
  createRekaProgressBarView,
  createRekaSliderView,
  defaultRekaLabels,
  RekaAccordionItemView,
  RekaAccordionView,
  RekaButtonView,
  RekaCardView,
  RekaCheckboxView,
  RekaDividerView,
  RekaMarkdownTable,
  RekaProgressBarView,
  RekaSliderView,
  RekaSwitchView,
  RekaTaskCheckbox,
  RekaToggleView,
  type RekaLabels
} from './primitives.ts'
