import type { Shape } from '@intelligent-md/core'
import type { ExplicitRegistration, Registration } from '@intelligent-md/runtime'

const text = { type: 'string' } as const
const flag = { type: 'boolean', default: false } as const
const number = { type: 'number', default: 0 } as const
const percentage = { ...number, min: 0, max: 100 }
const stringValue = { ...text, default: '' }
const optionText = { ...text, required: true, minLength: 1 }
const selectOptions = {
  type: 'array',
  required: true,
  minLength: 1,
  items: {
    type: 'object',
    fields: { label: optionText, value: optionText, disabled: flag }
  }
} as const
const tone = { type: 'enum', values: ['neutral', 'info', 'success', 'danger'] } as const
const statusTone = { type: 'enum', values: ['primary', 'success', 'warning', 'danger', 'info'] } as const
const range = {
  label: text,
  min: number,
  max: { ...number, default: 100 },
  step: { ...number, min: 0.001, default: 1 }
}

export type SelectOption = { label: string; value: string; disabled?: boolean }

// Keep the first option for each key. A shared binding can also contain a
// value outside this list, in which case the control shows its placeholder.
export function resolveSelection(options: SelectOption[], value?: string) {
  const byValue = new Map<string, SelectOption>()
  for (const item of options) {
    if (!byValue.has(item.value)) byValue.set(item.value, item)
  }
  return {
    items: byValue.size === options.length ? options : [...byValue.values()],
    value: value !== undefined && byValue.has(value) ? value : null
  }
}

function field(value: Shape, props: Record<string, Shape>) {
  return {
    preview: { partial: true, require: ['label'] },
    contract: {
      content: 'none',
      props: { value, ...props },
      model: { prop: 'value', event: 'change' },
      events: { change: value }
    }
  } as const
}

const choice = {
  content: 'inline',
  props: { checked: flag, label: text },
  model: { prop: 'checked', event: 'change' },
  events: { change: flag }
} as const

// Each official UI preset chooses its own subset. The runtime accepts independent third-party contracts.
export const presetContracts = {
  Row: {
    preview: true,
    contract: { content: 'blocks', props: { gutter: { type: 'integer', min: 0, max: 32 } } }
  },
  Col: {
    preview: true,
    contract: { content: 'blocks', props: { span: { type: 'integer', min: 1, max: 24 } } }
  },
  Card: {
    preview: { partial: true, require: ['title'] },
    contract: { content: 'blocks', props: { title: text } }
  },
  CodeBlock: {
    preview: { partial: true, require: ['code'] },
    contract: { content: 'none', props: { code: { ...text, required: true }, lang: text, meta: text } }
  },
  Image: {
    preview: { partial: true, require: ['src'] },
    contract: {
      content: 'none',
      props: {
        src: { ...text, required: true },
        alt: text,
        title: text,
        width: { type: 'integer', min: 1 },
        height: { type: 'integer', min: 1 },
        fit: { type: 'enum', values: ['cover', 'contain'], default: 'contain' }
      }
    }
  },
  Divider: { contract: { content: 'none', props: {} } },
  Alert: {
    preview: { partial: true, require: ['title'] },
    contract: { content: 'inline', props: { title: text, tone } }
  },
  Badge: {
    contract: { content: 'inline', props: { tone, variant: { type: 'enum', values: ['soft', 'outline'] } } }
  },
  Statistic: {
    preview: { partial: true, require: ['value'] },
    contract: {
      content: 'none',
      props: {
        title: text,
        value: { type: 'number', required: true },
        prefix: text,
        suffix: text,
        precision: { type: 'integer', min: 0, max: 6 },
        tone: statusTone
      }
    }
  },
  Timeline: { preview: true, contract: { content: 'blocks', props: {} } },
  TimelineItem: {
    preview: true,
    contract: { content: 'blocks', props: { timestamp: text, tone: statusTone, hollow: flag } }
  },
  Rate: {
    contract: {
      content: 'none',
      props: { value: { type: 'integer', min: 0, max: 5, default: 0 }, label: text, showScore: flag },
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'integer', min: 0, max: 5 } }
    }
  },
  ProgressBar: field(percentage, { label: text }),
  Meter: field(percentage, { label: text }),
  Slider: field(number, range),
  NumberField: field(number, range),
  TextField: field(stringValue, { label: text, placeholder: text, multiline: flag }),
  Select: {
    ...field(stringValue, { label: text, placeholder: text, options: selectOptions, disabled: flag }),
    preview: false
  },
  Checkbox: { preview: false, contract: choice },
  Switch: { contract: choice },
  Toggle: {
    contract: {
      content: 'inline',
      props: { pressed: flag },
      model: { prop: 'pressed', event: 'change' },
      events: { change: flag }
    }
  },
  Button: {
    contract: {
      content: 'inline',
      props: { variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' } },
      events: { press: { type: 'object', fields: {} } }
    }
  }
} satisfies Record<string, Pick<ExplicitRegistration, 'contract' | 'preview'>>

export type PresetContractName = keyof typeof presetContracts
export type OptionalFeatures<Name extends string> = boolean | readonly Name[]

export function enabled<Name extends string>(optional: OptionalFeatures<Name> | undefined, name: Name) {
  return typeof optional === 'boolean' ? optional : optional?.includes(name) ?? false
}

type Adapter = Pick<Registration, 'component' | 'skeleton' | 'props' | 'events' | 'encode' | 'decode'>
type ExtraProps = Partial<Record<PresetContractName, Record<string, Shape>>>

export function bindPresetContracts<Name extends PresetContractName>(
  adapters: Partial<Record<Name, Adapter>>,
  extraProps: ExtraProps = {}
): Partial<Record<Name, ExplicitRegistration>> {
  const components: Partial<Record<Name, ExplicitRegistration>> = {}
  for (const name of Object.keys(adapters) as Name[]) {
    const adapter = adapters[name]
    if (!adapter) continue
    const spec: Pick<ExplicitRegistration, 'contract' | 'preview'> = presetContracts[name]
    components[name] = {
      ...adapter,
      ...spec,
      contract: { ...spec.contract, props: { ...spec.contract.props, ...extraProps[name] } }
    }
  }
  return components
}
