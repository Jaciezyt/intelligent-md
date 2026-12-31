import { createElement as h, type CSSProperties, type ReactNode } from 'react'
import { Button, Checkbox, Input, InputNumber, Select, Slider, Switch } from 'antd'
import { resolveSelection, type SelectOption } from '@intelligent-md/preset-contract'

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

export type AntDesignControlLabels = {
  value: string
  progress: string
  meter: string
  select: string
}

const buttonTypes: Record<ButtonVariant, 'primary' | 'default' | 'text'> = {
  primary: 'primary',
  secondary: 'default',
  ghost: 'text'
}

function updateFiniteNumber(onChange?: (value: number) => void) {
  return (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) onChange?.(value)
  }
}

export type AntSliderProps = {
  label?: string
  value?: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  onChange?: (value: number) => void
}

export function createAntSliderView(defaultLabel: string) {
  return function AntSliderView({ label, value = 0, min, max, step, disabled, onChange }: AntSliderProps) {
    const slider = h(Slider, {
      ariaLabelForHandle: label ?? defaultLabel,
      value,
      min,
      max,
      step,
      disabled,
      onChange: updateFiniteNumber(onChange)
    })
    if (!label) return slider
    return h('div', { className: 'imd-antd-slider-wrap' },
      h('div', { className: 'imd-antd-slider-row' },
        h('span', null, label),
        h('output', { className: 'imd-antd-num' }, value)),
      slider)
  }
}

export function createAntKitSlider(defaultLabel: string) {
  return function AntKitSlider({ label, value = 0, min, max, step, disabled, onChange, className }: AntSliderProps & { className?: string }) {
    return h(Slider, {
      className,
      ariaLabelForHandle: label ?? defaultLabel,
      value,
      min,
      max,
      step,
      disabled,
      onChange: updateFiniteNumber(onChange)
    })
  }
}

export type AntNumberFieldProps = {
  label?: string
  value?: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  size?: 'small' | 'middle' | 'large'
  className?: string
  onChange?: (value: number) => void
}

export function createAntNumberFieldView(defaultLabel: string) {
  return function AntNumberFieldView({ label, value, min, max, step, disabled, size, className, onChange }: AntNumberFieldProps) {
    return h(InputNumber<number>, {
      className,
      'aria-label': label ?? defaultLabel,
      value,
      min,
      max,
      step,
      disabled,
      size,
      // Keep the last shared numeric value while the input is temporarily cleared during editing.
      onChange: updateFiniteNumber(onChange)
    })
  }
}

export type AntTextFieldProps = {
  label?: string
  value?: string
  placeholder?: string
  multiline?: boolean
  disabled?: boolean
  onChange?: (value: string) => void
}

export function AntTextFieldView({ label, value = '', placeholder, multiline, disabled, onChange }: AntTextFieldProps) {
  const common = { 'aria-label': label, value, placeholder, disabled }
  return multiline
    ? h(Input.TextArea, { ...common, onChange: event => onChange?.(event.target.value) })
    : h(Input, { ...common, onChange: event => onChange?.(event.target.value) })
}

export type AntSelectProps = {
  options: SelectOption[]
  value?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  onChange?: (value: string) => void
}

export function createAntSelectView(defaultPlaceholder: string) {
  return function AntSelectView({ options, value, label, placeholder = defaultPlaceholder, disabled, onChange }: AntSelectProps) {
    const selection = resolveSelection(options, value)
    return h(Select<string | null>, {
      className: 'imd-antd-select',
      'aria-label': label || placeholder,
      placeholder,
      options: selection.items,
      value: selection.value,
      disabled,
      virtual: false,
      onChange: next => onChange?.(next ?? '')
    })
  }
}

export type AntCheckboxProps = {
  checked?: boolean
  label?: string
  disabled?: boolean
  children?: ReactNode
  onChange?: (checked: boolean) => void
}

export function AntCheckboxView({ checked, label, disabled, children, onChange }: AntCheckboxProps) {
  return h(Checkbox, {
    ...{ 'aria-label': label },
    checked,
    disabled,
    onChange: event => onChange?.(event.target.checked)
  }, children)
}

export function AntTaskCheckbox({ checked = false, disabled = true }: { checked?: boolean; disabled?: boolean }) {
  return h(Checkbox, {
    checked,
    disabled,
    tabIndex: -1,
    className: 'imd-antd-task-checkbox'
  })
}

export type AntSwitchProps = {
  checked?: boolean
  label?: string
  disabled?: boolean
  checkedText?: string
  uncheckedText?: string
  children?: ReactNode
  onChange?: (checked: boolean) => void
}

export function AntSwitchView({ checked, label, disabled, checkedText, uncheckedText, children, onChange }: AntSwitchProps) {
  const control = h(Switch, {
    ...{ 'aria-label': label },
    checked,
    disabled,
    checkedChildren: checkedText,
    unCheckedChildren: uncheckedText,
    onChange: next => onChange?.(next)
  })
  if (children === undefined || children === null || children === '') return control
  return h('label', { className: 'imd-antd-switch-row' },
    control,
    h('span', { className: 'imd-antd-switch-label' }, children))
}

export type AntToggleProps = {
  pressed?: boolean
  disabled?: boolean
  children?: ReactNode
  onChange?: (pressed: boolean) => void
}

export function AntToggleView({ pressed = false, disabled, children, onChange }: AntToggleProps) {
  return h(Button, {
    autoInsertSpace: false,
    type: pressed ? 'primary' : 'default',
    'aria-pressed': pressed,
    disabled,
    onClick: () => onChange?.(!pressed)
  }, children)
}

export type AntButtonProps = {
  variant?: ButtonVariant
  danger?: boolean
  shape?: 'default' | 'circle' | 'round'
  block?: boolean
  size?: 'small' | 'middle' | 'large'
  disabled?: boolean
  style?: CSSProperties
  children?: ReactNode
  onPress?: () => void
}

export function AntButtonView({ variant = 'secondary', danger, shape, block, size, disabled, style, children, onPress }: AntButtonProps) {
  return h(Button, {
    autoInsertSpace: false,
    type: buttonTypes[variant],
    danger,
    shape,
    block,
    size,
    disabled,
    style,
    onClick: onPress
  }, children)
}
