import type { CalloutKind } from '@intelligent-md/core'
import type { Locale } from '../shared/i18n.ts'

export type { CalloutKind }
export type CalloutTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral' | 'important'

export type CalloutSpec = {
  kind: CalloutKind
  tone: CalloutTone
  labels: Record<Locale, string>
}

export const calloutSpecs: Record<CalloutKind, CalloutSpec> = {
  note: { kind: 'note', tone: 'info', labels: { zh: '说明', en: 'Note' } },
  abstract: { kind: 'abstract', tone: 'info', labels: { zh: '摘要', en: 'Abstract' } },
  info: { kind: 'info', tone: 'info', labels: { zh: '信息', en: 'Info' } },
  todo: { kind: 'todo', tone: 'info', labels: { zh: '待办', en: 'Todo' } },
  tip: { kind: 'tip', tone: 'success', labels: { zh: '提示', en: 'Tip' } },
  important: { kind: 'important', tone: 'important', labels: { zh: '重要', en: 'Important' } },
  success: { kind: 'success', tone: 'success', labels: { zh: '成功', en: 'Success' } },
  question: { kind: 'question', tone: 'neutral', labels: { zh: '常见问题', en: 'Question' } },
  warning: { kind: 'warning', tone: 'warning', labels: { zh: '警告', en: 'Warning' } },
  caution: { kind: 'caution', tone: 'danger', labels: { zh: '注意', en: 'Caution' } },
  failure: { kind: 'failure', tone: 'danger', labels: { zh: '失败', en: 'Failure' } },
  danger: { kind: 'danger', tone: 'danger', labels: { zh: '危险', en: 'Danger' } },
  bug: { kind: 'bug', tone: 'danger', labels: { zh: '缺陷', en: 'Bug' } },
  example: { kind: 'example', tone: 'neutral', labels: { zh: '示例', en: 'Example' } },
  quote: { kind: 'quote', tone: 'neutral', labels: { zh: '引用', en: 'Quote' } }
}
