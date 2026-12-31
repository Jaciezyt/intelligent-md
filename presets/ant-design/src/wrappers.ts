import { createElement as h, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Alert, Card, Divider, Image, Progress, Rate, Statistic, Tag, theme } from 'antd'

type Tone = 'neutral' | 'info' | 'success' | 'danger' | 'warning' | 'primary'
type StatusTone = 'primary' | 'success' | 'warning' | 'danger' | 'info'
type ProgressVariant = 'line' | 'circle' | 'dashboard'
type ProgressStatus = 'normal' | 'active' | 'success' | 'exception'

const tagColors: Record<Tone, string> = {
  neutral: 'default',
  primary: 'blue',
  info: 'processing',
  success: 'success',
  warning: 'warning',
  danger: 'error'
}

const alertTypes: Record<'neutral' | 'info' | 'success' | 'warning' | 'danger', 'info' | 'success' | 'warning' | 'error'> = {
  neutral: 'info',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'error'
}

function resolveStatusColor(tone: StatusTone | undefined, token: ReturnType<typeof theme.useToken>['token']): string | undefined {
  switch (tone) {
    case 'primary': return token.colorPrimary
    case 'success': return token.colorSuccess
    case 'warning': return token.colorWarning
    case 'danger': return token.colorError
    case 'info': return token.colorInfo
    default: return undefined
  }
}

export type AntCardProps = {
  title?: string
  variant?: 'outlined' | 'borderless'
  size?: 'medium' | 'small'
  hoverable?: boolean
  children?: ReactNode
}

export function AntCardView({ title, variant, size, hoverable, children }: AntCardProps) {
  return h(Card, { title, variant, size, hoverable, className: 'imd-antd-card' }, children)
}

export type AntDividerProps = {
  dashed?: boolean
  variant?: 'solid' | 'dashed' | 'dotted'
}

export function AntDividerView({ dashed, variant }: AntDividerProps) {
  return h(Divider, { dashed, variant })
}

export type AntImageProps = {
  src: string
  alt?: string
  title?: string
  width?: number
  height?: number
  fit?: 'cover' | 'contain'
  preview?: boolean
  previewSrcList?: string[]
  initialIndex?: number
}

export function createAntImageView(allowPreview: boolean) {
  return function AntImageView({
    src,
    alt,
    title,
    width,
    height,
    fit = 'contain',
    preview = true,
    previewSrcList,
    initialIndex
  }: AntImageProps) {
    const [current, setCurrent] = useState(initialIndex ?? 0)
    useEffect(() => {
      if (initialIndex !== undefined) setCurrent(initialIndex)
    }, [initialIndex])

    const img = h(Image, {
      src,
      alt,
      title,
      width,
      height,
      className: 'imd-antd-image',
      styles: { image: { objectFit: fit } },
      preview: allowPreview && preview !== false
    })

    if (!allowPreview || preview === false || !previewSrcList?.length) return img
    return h(Image.PreviewGroup, {
      items: previewSrcList,
      preview: { current, onChange: setCurrent }
    }, img)
  }
}

export type AntAlertProps = {
  title?: string
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger'
  showIcon?: boolean
  closable?: boolean
  banner?: boolean
  children?: ReactNode
}

export function AntAlertView({ title, tone = 'info', showIcon, closable, banner, children }: AntAlertProps) {
  return h(Alert, {
    type: alertTypes[tone],
    title: title || children,
    description: title ? children : undefined,
    showIcon: showIcon ?? tone !== 'neutral',
    closable,
    banner,
    className: tone === 'neutral' ? 'imd-antd-alert imd-antd-alert-neutral' : 'imd-antd-alert'
  })
}

export type AntBadgeProps = {
  tone?: Tone
  variant?: 'soft' | 'outline' | 'solid'
  children?: ReactNode
}

export function AntBadgeView({ tone = 'neutral', variant = 'soft', children }: AntBadgeProps) {
  let tagVariant: 'filled' | 'outlined' | 'solid' = 'filled'
  if (variant === 'outline') tagVariant = 'outlined'
  else if (variant === 'solid') tagVariant = 'solid'
  return h(Tag, { color: tagColors[tone], variant: tagVariant, className: 'imd-antd-badge' }, children)
}

export type AntProgressBarProps = {
  value?: number
  label?: string
  variant?: ProgressVariant
  status?: ProgressStatus
  strokeWidth?: number
}

export function createAntProgressBarView(defaultLabel: string) {
  return function AntProgressBarView({ value = 0, label, variant, status, strokeWidth }: AntProgressBarProps) {
    const isCircular = variant === 'circle' || variant === 'dashboard'
    let strokeProps: { strokeWidth?: number; size?: [string, number] } = {}
    if (strokeWidth !== undefined) {
      strokeProps = isCircular ? { strokeWidth } : { size: ['100%', strokeWidth] }
    }
    const progress = h(Progress, {
      'aria-label': label ?? defaultLabel,
      percent: value,
      type: variant,
      status,
      ...strokeProps,
      className: isCircular ? 'imd-antd-progress-circle' : undefined
    })
    if (!label || isCircular) return progress
    return h('div', { className: 'imd-antd-progress-wrap' },
      h('div', { className: 'imd-antd-progress-label' }, label),
      progress)
  }
}

export type AntMeterProps = {
  value?: number
  label?: string
}

export function createAntMeterView(defaultLabel: string) {
  return function AntMeterView({ value = 0, label }: AntMeterProps) {
    const meter = h(Progress, {
      ...{ role: 'meter' },
      'aria-label': label ?? defaultLabel,
      percent: value,
      showInfo: false
    })
    if (!label) return meter
    return h('div', { className: 'imd-antd-meter-wrap' },
      h('div', { className: 'imd-antd-meter-row' },
        h('span', null, label),
        h('span', { className: 'imd-antd-num' }, `${value}%`)),
      meter)
  }
}

export type AntStatisticProps = {
  title?: string
  value: number
  prefix?: string
  suffix?: string
  precision?: number
  tone?: StatusTone
}

export function AntStatisticView({ title, value, prefix, suffix, precision, tone }: AntStatisticProps) {
  const { token } = theme.useToken()
  const color = resolveStatusColor(tone, token)
  return h(Statistic, {
    title,
    value,
    prefix,
    suffix,
    precision,
    styles: color ? { content: { color } } : undefined
  })
}

export type AntRateProps = {
  value?: number
  label?: string
  showScore?: boolean
  disabled?: boolean
  onChange?: (value: number) => void
}

export function AntRateView({ value = 0, label, showScore, disabled, onChange }: AntRateProps) {
  const rate = h(Rate, {
    ...{ 'aria-label': label },
    value,
    disabled,
    onChange: next => onChange?.(Math.round(next))
  })
  if (!showScore) return rate
  return h('span', { className: 'imd-antd-rate-wrap' },
    rate,
    h('span', { className: 'imd-antd-rate-score imd-antd-num' }, value))
}

export function AntTimelineView({ children }: { children?: ReactNode }) {
  const { token } = theme.useToken()
  const style = {
    '--imd-antd-rail-color': token.colorSplit,
    '--imd-antd-bg': token.colorBgContainer,
    '--imd-antd-muted': token.colorTextDescription
  } as CSSProperties
  return h('ol', { className: 'imd-antd-timeline', style }, children)
}

export type AntTimelineItemProps = {
  timestamp?: string
  tone?: StatusTone
  hollow?: boolean
  children?: ReactNode
}

export function AntTimelineItemView({ timestamp, tone = 'primary', hollow, children }: AntTimelineItemProps) {
  const { token } = theme.useToken()
  const dotColor = resolveStatusColor(tone, token) ?? token.colorPrimary
  const style = {
    '--imd-antd-dot-color': dotColor,
    '--imd-antd-rail-color': token.colorSplit,
    '--imd-antd-bg': token.colorBgContainer,
    '--imd-antd-muted': token.colorTextDescription
  } as CSSProperties
  return h('li', {
    className: 'imd-antd-timeline-item',
    'data-tone': tone,
    'data-hollow': hollow ? '' : undefined,
    style
  },
  h('span', { className: 'imd-antd-timeline-tail', 'aria-hidden': 'true' }),
  h('span', { className: 'imd-antd-timeline-dot', 'aria-hidden': 'true' }),
  h('div', { className: 'imd-antd-timeline-body' },
    timestamp ? h('div', { className: 'imd-antd-timeline-timestamp' }, timestamp) : null,
    h('div', { className: 'imd-antd-timeline-content' }, children)))
}
