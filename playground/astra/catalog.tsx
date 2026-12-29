import type { ChangeEvent, ComponentProps, ReactNode } from 'react'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardTitle,
  Checkbox,
  Input,
  Label,
  Meter,
  NumberField,
  Progress,
  Separator,
  Slider,
  Switch,
  Textarea,
  Toggle,
  type CardEmphasis,
  type Tone
} from '@astrafoundry/design/ui'
import { functionPlotView, Plot } from '@intelligent-md/function-plot/react'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import type { Shape } from '@intelligent-md/core'

type Content = { title?: string; children?: ReactNode }
type Measurement = { label?: string; value?: number }

function AstraCard({ title, emphasis, children }: Content & { emphasis?: CardEmphasis }) {
  return <Card emphasis={emphasis} className="flex flex-col gap-3 p-5">
    {title && <CardTitle>{title}</CardTitle>}
    {children}
  </Card>
}

function AstraAlert({ title, tone = 'info', children }: Content & { tone?: Tone }) {
  return <Alert tone={tone}>
    {title && <AlertTitle>{title}</AlertTitle>}
    {children && <AlertDescription>{children}</AlertDescription>}
  </Alert>
}

function AstraSlider({ label = '数值', value = 0, ...props }: Measurement & ComponentProps<typeof Slider>) {
  return <div className="flex flex-col gap-1" data-material="raised">
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <output className="tabular-nums">{value}</output>
    </div>
    <Slider {...props} aria-label={label} value={value} />
  </div>
}

function AstraNumberField({ onValueChange, ...props }: ComponentProps<typeof NumberField>) {
  // The field can be temporarily empty while editing. Keep the last shared numeric value.
  return <NumberField {...props} onValueChange={(value, details) => {
    if (value !== null) onValueChange?.(value, details)
  }} />
}

type PlotParameterProps = {
  label: string
  min: number
  max: number
  step?: number
  value: number
  onChange: (value: number) => void
}

// The plot owns its parameters. Both inputs edit the same value, even during replay.
function PlotParameter({ label, onChange, ...range }: PlotParameterProps) {
  function update(value: number | readonly number[] | null) {
    if (typeof value === 'number') onChange(value)
  }
  return <div className="flex items-center gap-3" data-material="raised">
    <span className="font-medium">{label}</span>
    <Slider {...range} className="min-w-0 flex-1" aria-label={'系数 ' + label} onValueChange={update} />
    <NumberField {...range} size="sm" className="w-28" aria-label={'输入系数 ' + label}
      decrementLabel="减少" incrementLabel="增加" onValueChange={update} />
  </div>
}

function PlotButton(props: ComponentProps<typeof Button>) {
  return <Button {...props} variant="secondary" size="sm" />
}

function AstraProgress({ label, value = 0, tone }: Measurement & { tone?: 'ink' | 'result' }) {
  return <div className="flex flex-col gap-2">
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <span className="tabular-nums">{value}%</span>
    </div>
    <Progress aria-label={label ?? '进度'} value={value} tone={tone} />
  </div>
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

// Keep the document event stable while mapping each controlled prop to the library callback.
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

const check = model('checked', flag, {}, 'inline')
const field = {
  ...model('value', { ...text, default: '' }, { label: text, placeholder: text }, 'none', 'partial'),
  props: { label: 'aria-label' },
  events: { change: 'onChange' },
  decode: { change: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => event.target.value }
}

const components = {
  FunctionPlot: {
    ...functionPlotView({
      Plot,
      Slider: PlotParameter,
      Button: { component: PlotButton, events: { press: 'click' } },
      Text: 'strong'
    }),
    preview: { partial: true, atomic: ['curves.expression', 'parameters'] }
  },
  Card: {
    component: AstraCard,
    preview: { partial: true, require: ['title'] },
    contract: { content: 'blocks', props: { title: text, emphasis: { type: 'enum', values: ['plain', 'quiet', 'focus'] } } }
  },
  Alert: {
    component: AstraAlert,
    preview: { partial: true, require: ['title'] },
    contract: { content: 'inline', props: { title: text, tone } }
  },
  Badge: {
    component: Badge,
    contract: { content: 'inline', props: { tone, variant: { type: 'enum', values: ['soft', 'outline'] } } }
  },
  Separator: { component: Separator, contract: { content: 'none', props: {} } },
  Progress: {
    component: AstraProgress,
    ...model('value', percentage, { label: text, tone: { type: 'enum', values: ['ink', 'result'] } }, 'none', { partial: true, require: ['label'] })
  },
  Meter: {
    component: ({ label, value }: Measurement) => <Meter aria-label={label ?? '用量'} value={value ?? 0} />,
    ...model('value', percentage, { label: text }, 'none', { partial: true, require: ['label'] })
  },
  Slider: {
    component: AstraSlider,
    ...model('value', number, range, 'none', { partial: true, require: ['label'] })
  },
  NumberField: {
    component: AstraNumberField,
    ...model('value', number, {
      ...range,
      incrementLabel: { ...text, default: '增加' },
      decrementLabel: { ...text, default: '减少' }
    }, 'none', { partial: true, require: ['label'] }),
    props: { label: 'aria-label' }
  },
  Checkbox: {
    ...check,
    component: ({ children, ...props }: ComponentProps<typeof Checkbox>) => <Label><Checkbox {...props} />{children}</Label>
  },
  Switch: {
    ...check,
    component: ({ children, ...props }: ComponentProps<typeof Switch>) => <Label><Switch {...props} />{children}</Label>
  },
  Toggle: { component: Toggle, ...model('pressed', flag, {}, 'inline') },
  Input: { component: Input, ...field },
  // The Markdown scanner reserves <textarea> (case-insensitive) for raw HTML.
  AstraTextarea: { component: Textarea, ...field },
  Button: {
    component: Button,
    ...model('value', number, {
      target: number,
      variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' }
    }, 'inline'),
    props: { value: 'data-current', target: 'value' },
    events: { change: 'onClick' },
    decode: { change: (event: { currentTarget: HTMLButtonElement }) => Number(event.currentTarget.value) }
  }
} satisfies Record<string, Registration>

function AstraMarkdownTable({ children }: { children?: ReactNode }) {
  return <div className="my-3 overflow-x-auto rounded-xl border border-border bg-card">
    <table className="w-full border-collapse text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_th]:bg-secondary/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium">
      {children}
    </table>
  </div>
}

export function createAstraRuntime() {
  return createIntelligentMD({
    layouts: false,
    components,
    markdown: { hr: 'Separator', table: AstraMarkdownTable }
  })
}
