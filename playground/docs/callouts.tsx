import {
  Children,
  cloneElement,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { Alert, AlertTitle, Kbd } from '@astrafoundry/design/ui'
import { Bug } from '@astrafoundry/icons/bug'
import { ChevronDown } from '@astrafoundry/icons/chevron-down'
import { ChevronRight } from '@astrafoundry/icons/chevron-right'
import { CircleAlert } from '@astrafoundry/icons/circle-alert'
import { CircleCheck } from '@astrafoundry/icons/circle-check'
import { CircleHelp } from '@astrafoundry/icons/circle-help'
import { CircleX } from '@astrafoundry/icons/circle-x'
import { ClipboardList } from '@astrafoundry/icons/clipboard-list'
import { FileText } from '@astrafoundry/icons/file-text'
import { Flame } from '@astrafoundry/icons/flame'
import { Info } from '@astrafoundry/icons/info'
import { Lightbulb } from '@astrafoundry/icons/lightbulb'
import { ListChecks } from '@astrafoundry/icons/list-checks'
import { Quote } from '@astrafoundry/icons/quote'
import { ShieldAlert } from '@astrafoundry/icons/shield-alert'
import { Sparkles } from '@astrafoundry/icons/sparkles'
import { TriangleAlert } from '@astrafoundry/icons/triangle-alert'
import type { CalloutKind } from '@intelligent-md/core'
import type { Locale } from '../shared/i18n.ts'
import { calloutSpecs, type CalloutTone } from './dialects.ts'

const CALLOUT_ICONS: Record<CalloutKind, typeof Info> = {
  note: FileText,
  abstract: ClipboardList,
  info: Info,
  todo: ListChecks,
  tip: Lightbulb,
  important: Flame,
  success: CircleCheck,
  question: CircleHelp,
  warning: TriangleAlert,
  caution: ShieldAlert,
  failure: CircleX,
  danger: CircleAlert,
  bug: Bug,
  example: Sparkles,
  quote: Quote
}

const ALERT_TONE_MAP: Record<CalloutTone, 'info' | 'success' | 'danger' | 'neutral'> = {
  info: 'info',
  success: 'success',
  warning: 'danger',
  danger: 'danger',
  neutral: 'neutral',
  important: 'info'
}

export function replaceBrInCells(node: ReactNode): ReactNode {
  if (typeof node === 'string') {
    if (!/<br\s*\/?>/i.test(node)) return node
    return node.split(/(<br\s*\/?>)/i).map((part, i) => (
      /^<br\s*\/?>$/i.test(part) ? <br key={`br-${i}`} /> : part
    ))
  }
  if (Array.isArray(node)) return Children.map(node, replaceBrInCells)
  if (!isValidElement(node)) return node
  if (node.type === 'code' || node.type === 'pre') return node
  const element = node as ReactElement<{ children?: ReactNode }>
  if (element.props.children === undefined) return node
  return cloneElement(element, undefined, replaceBrInCells(element.props.children))
}

export function DocsKbd({ value, children }: { value?: unknown; children?: ReactNode }) {
  return <Kbd>{typeof value === 'string' ? value : children}</Kbd>
}

export function DocsMark({ children }: { children?: ReactNode }) {
  return <mark className="docs-mark">{children}</mark>
}

export type DocsCalloutProps = {
  kind?: unknown
  title?: unknown
  titleContent?: ReactNode
  foldable?: unknown
  children?: ReactNode
  locale: Locale
}

export function DocsCallout({ kind, title, titleContent, foldable, children, locale }: DocsCalloutProps) {
  const resolvedKind: CalloutKind = typeof kind === 'string' && Object.hasOwn(calloutSpecs, kind)
    ? kind as CalloutKind
    : 'note'
  const fold = foldable === 'expanded' || foldable === 'collapsed' ? foldable : undefined
  const [open, setOpen] = useState(() => fold !== 'collapsed')
  const spec = calloutSpecs[resolvedKind]
  const Icon = CALLOUT_ICONS[resolvedKind]
  const heading = titleContent ?? (typeof title === 'string' && title ? title : spec.labels[locale])
  const isCollapsible = fold !== undefined

  return <Alert
    tone={ALERT_TONE_MAP[spec.tone]}
    icon={<Icon size={16} className="docs-callout-icon" />}
    data-callout={resolvedKind}
    data-callout-tone={spec.tone}
    className={`docs-callout docs-callout-${spec.tone}`}
  >
    {isCollapsible ? (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="docs-callout-toggle"
      >
        <span className="font-medium text-foreground">{heading}</span>
        {open
          ? <ChevronDown size={15} className="shrink-0 text-muted-foreground" />
          : <ChevronRight size={15} className="shrink-0 text-muted-foreground" />}
      </button>
    ) : (
      <AlertTitle className="docs-callout-title">{heading}</AlertTitle>
    )}
    {(!isCollapsible || open) && children && (
      <div className="docs-callout-body">{children}</div>
    )}
  </Alert>
}
