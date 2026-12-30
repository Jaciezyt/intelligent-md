import { createElement as h, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { resolveSelection, type SelectOption } from '@intelligent-md/preset-contract'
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
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  Separator,
  Slider,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  Toggle,
  type CardEmphasis,
  type Tone
} from '@astrafoundry/design/ui'

export type AstraLabels = {
  value: string
  progress: string
  meter: string
  increment: string
  decrement: string
  parameter: (name: string) => string
  parameterInput: (name: string) => string
}

export const defaultAstraLabels: AstraLabels = {
  value: 'Value',
  progress: 'Progress',
  meter: 'Meter',
  increment: 'Increase',
  decrement: 'Decrease',
  parameter: name => `Parameter ${name}`,
  parameterInput: name => `Input ${name}`
}

type ContentProps = { title?: string; children?: ReactNode }
type MeasurementProps = { label?: string; value?: number }

export function AstraCard({ title, emphasis, children }: ContentProps & { emphasis?: CardEmphasis }) {
  return h(Card, { emphasis, className: 'imd-astra-card' },
    title ? h(CardTitle, null, title) : null,
    children)
}

export function AstraAlert({ title, tone = 'info', children }: ContentProps & { tone?: Tone }) {
  return h(Alert, { tone },
    title ? h(AlertTitle, null, title) : null,
    children ? h(AlertDescription, null, children) : null)
}

export function createAstraSlider(defaultLabel: string) {
  return function AstraSlider({ label = defaultLabel, value = 0, ...props }: MeasurementProps & ComponentProps<typeof Slider>) {
    return h('div', { className: 'imd-astra-slider', 'data-material': 'raised' },
      h('div', { className: 'imd-astra-meter-row' },
        h('span', null, label),
        h('output', { className: 'imd-astra-num' }, value)),
      h(Slider, { ...props, 'aria-label': label, value }))
  }
}

export function AstraNumberField({ onValueChange, ...props }: ComponentProps<typeof NumberField>) {
  // The field can be temporarily empty while editing. Keep the last shared numeric value.
  return h(NumberField, {
    ...props,
    onValueChange(value, details) {
      if (value !== null) onValueChange?.(value, details)
    }
  })
}

export function createAstraProgressBar(defaultLabel: string) {
  return function AstraProgressBar({ label, value = 0, tone }: MeasurementProps & { tone?: 'ink' | 'result' }) {
    return h('div', { className: 'imd-astra-progress' },
      h('div', { className: 'imd-astra-meter-row' },
        h('span', null, label),
        h('span', { className: 'imd-astra-num' }, `${value}%`)),
      h(Progress, { 'aria-label': label ?? defaultLabel, value, tone }))
  }
}

export function createAstraMeter(defaultLabel: string) {
  return function AstraMeter({ label, value }: MeasurementProps) {
    return h(Meter, { 'aria-label': label ?? defaultLabel, value: value ?? 0 })
  }
}

export function AstraCheckbox({ children, ...props }: ComponentProps<typeof Checkbox>) {
  return h(Label, null, h(Checkbox, props), children)
}

export function AstraTaskCheckbox({ checked = false, disabled = true }: { checked?: boolean; disabled?: boolean }) {
  return h(Checkbox, {
    checked,
    disabled,
    readOnly: true,
    tabIndex: -1,
    className: 'imd-astra-task-checkbox'
  })
}

export function AstraSwitch({ children, ...props }: ComponentProps<typeof Switch>) {
  return h(Label, null, h(Switch, props), children)
}

export type AstraTextFieldProps = {
  value?: string
  placeholder?: string
  multiline?: boolean
  'aria-label'?: string
  onChange?: ComponentProps<typeof Input>['onChange'] & ComponentProps<typeof Textarea>['onChange']
}

export function AstraTextField({ multiline, ...props }: AstraTextFieldProps) {
  return multiline ? h(Textarea, props) : h(Input, props)
}

type AstraSelectProps = {
  options: SelectOption[]
  value?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  onValueChange?: (value: string) => void
}

export function AstraSelect({ options, value, label, placeholder = 'Select', disabled, onValueChange }: AstraSelectProps) {
  const selection = resolveSelection(options, value)
  const items = selection.items.map(item => h(SelectItem, {
    key: item.value,
    value: item.value,
    disabled: item.disabled
  }, item.label))
  return h(Select<string>, {
    ...selection,
    disabled,
    onValueChange: next => onValueChange?.(next ?? '')
  },
  h(SelectTrigger, { 'aria-label': label || placeholder, className: 'imd-astra-select' }, h(SelectValue, { placeholder })),
  h(SelectPopup, null, items))
}

type CellAlign = 'start' | 'center' | 'end'

function normalizeAlign(raw: unknown, style?: CSSProperties): { align?: CellAlign; style?: CSSProperties } {
  const source = typeof raw === 'string' ? raw : style?.textAlign
  let align: CellAlign | undefined
  if (source === 'left' || source === 'start') align = 'start'
  else if (source === 'center') align = 'center'
  else if (source === 'right' || source === 'end') align = 'end'
  if (!style || style.textAlign === undefined) return { align, style }
  const nextStyle = { ...style }
  delete nextStyle.textAlign
  return { align, style: Object.keys(nextStyle).length ? nextStyle : undefined }
}

export function AstraTableCard({ children, ...props }: ComponentProps<typeof Table>) {
  return h(Card, { className: 'imd-astra-table-card' }, h(Table, props, children))
}

export function AstraTableHead({ align, style, ...props }: Omit<ComponentProps<typeof TableHead>, 'align'> & { align?: string }) {
  const resolved = normalizeAlign(align, style)
  return h(TableHead, { ...props, align: resolved.align, style: resolved.style })
}

export function AstraTableCell({ align, style, ...props }: Omit<ComponentProps<typeof TableCell>, 'align'> & { align?: string }) {
  const resolved = normalizeAlign(align, style)
  return h(TableCell, { ...props, align: resolved.align, style: resolved.style })
}

export {
  Badge,
  Button,
  Separator,
  Table,
  TableBody,
  TableHeader,
  TableRow,
  Toggle
}
