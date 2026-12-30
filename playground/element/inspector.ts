import { h, type Ref, type ShallowRef } from 'vue'
import { ElButton, ElDialog, ElDrawer, ElTag, ElText } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import type { ByokConfig } from '../shared/byok.ts'
import type { BlogExportTarget } from '../shared/export.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { VueBlogExportPanel } from '../shared/vue-export-panel.ts'
import { ElementByokForm } from './byok.ts'

export type ElementPanel = {
  title: string
  content: string
  messages?: PromptMessage[]
  blogExport?: BlogExportTarget
}

export function renderInspector(options: {
  panel: ShallowRef<ElementPanel | undefined>
  byokOpen: Ref<boolean>
  byok: Ref<ByokConfig | null>
  locale: Ref<Locale>
  copy: (text: string) => void
  onSaveByok: (config: ByokConfig) => void
  onClearByok: () => void
}) {
  const { panel, byokOpen, byok, locale, copy, onSaveByok, onClearByok } = options
  const data = panel.value
  const text = playgroundCopy[locale.value]
  return [
    h(ElDrawer, {
      title: data?.title,
      modelValue: !!data,
      size: 'min(680px, 100%)',
      destroyOnClose: true,
      onClose() { panel.value = undefined }
    }, {
      default: () => {
        if (data?.blogExport) {
          return h(VueBlogExportPanel, { target: data.blogExport, locale: locale.value, onCopy: copy })
        }
        if (data?.messages) {
          return data.messages.flatMap(({ role, content }) => [
            h(ElTag, { type: role === 'system' ? 'info' : 'primary' }, () => role),
            h(ElText, { tag: 'pre', class: 'code' }, () => content)
          ])
        }
        return h(ElText, { tag: 'pre', class: 'code' }, () => data?.content)
      },
      footer: () => data && !data.blogExport && h(ElButton, { icon: CopyDocument, onClick: () => copy(data.content) },
        () => data.messages ? text.copyMessagesJson : text.copy)
    }),
    h(ElDialog, {
      title: text.byokDialogTitle,
      modelValue: byokOpen.value,
      width: 'min(520px, 92vw)',
      destroyOnClose: true,
      'onUpdate:modelValue': (v: boolean) => { byokOpen.value = v }
    }, () => h(ElementByokForm, {
      initial: byok.value,
      locale: locale.value,
      onSave: onSaveByok,
      onClear: onClearByok
    }))
  ]
}
