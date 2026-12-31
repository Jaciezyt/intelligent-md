import { defineComponent, h, ref, watch, type PropType } from 'vue'
import UAlert from '@nuxt/ui/components/Alert.vue'
import UBadge from '@nuxt/ui/components/Badge.vue'
import UButton from '@nuxt/ui/components/Button.vue'
import UInput from '@nuxt/ui/components/Input.vue'
import USwitch from '@nuxt/ui/components/Switch.vue'
import { getByokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'
import type { BlogExportTarget } from '../shared/export.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { VueBlogExportPanel } from '../shared/vue-export-panel.ts'

export type NuxtInspectorPanel = {
  title: string
  content?: string
  messages?: PromptMessage[]
  blogExport?: BlogExportTarget
}

export const NuxtByokForm = defineComponent({
  name: 'NuxtByokForm',
  props: {
    locale: { type: String as PropType<Locale>, required: true },
    initial: { type: Object as PropType<ByokConfig | null>, default: null },
    inline: Boolean
  },
  emits: ['saved', 'cleared'],
  setup(props, { emit }) {
    const presets = () => getByokPresets(props.locale)
    const baseUrl = ref(props.initial?.baseUrl ?? presets()[0].baseUrl)
    const model = ref(props.initial?.model ?? presets()[0].model)
    const apiKey = ref(props.initial?.apiKey ?? '')
    const persist = ref(props.initial?.persist ?? false)
    const error = ref('')

    watch(() => props.initial, next => {
      if (!next) return
      baseUrl.value = next.baseUrl
      model.value = next.model
      apiKey.value = next.apiKey
      persist.value = Boolean(next.persist)
    })

    function submit() {
      const draft: ByokConfig = {
        baseUrl: baseUrl.value.trim(),
        model: model.value.trim(),
        apiKey: apiKey.value.trim(),
        persist: persist.value
      }
      const msg = validateByok(draft, props.locale)
      if (msg) {
        error.value = msg
        return
      }
      error.value = ''
      emit('saved', draft)
    }

    return () => {
      const copy = playgroundCopy[props.locale]
      return h('div', { class: 'nuxt-byok-form' }, [
        props.inline ? h('div', [
          h('h3', { class: 'nuxt-byok-title' }, copy.byokInlineTitle),
          h('p', { class: 'nuxt-byok-desc' }, copy.byokInlineDesc)
        ]) : null,
        h('div', { class: 'nuxt-btn-row' }, presets().map(preset =>
          h(UButton, {
            key: preset.label,
            size: 'xs',
            variant: 'outline',
            color: 'neutral',
            onClick: () => {
              baseUrl.value = preset.baseUrl
              model.value = preset.model
              error.value = ''
            }
          }, () => preset.label))),
        h('label', { class: 'nuxt-field-group' }, [
          h('span', copy.byokUrlLabel),
          h(UInput<string, Record<string, never>>, {
            modelValue: baseUrl.value,
            'onUpdate:modelValue': (v: unknown) => { baseUrl.value = String(v ?? '') }
          })
        ]),
        h('label', { class: 'nuxt-field-group' }, [
          h('span', copy.byokModelLabel),
          h(UInput<string, Record<string, never>>, {
            modelValue: model.value,
            'onUpdate:modelValue': (v: unknown) => { model.value = String(v ?? '') }
          })
        ]),
        h('label', { class: 'nuxt-field-group' }, [
          h('span', copy.byokKeyLabel),
          h(UInput<string, Record<string, never>>, {
            type: 'password',
            modelValue: apiKey.value,
            'onUpdate:modelValue': (v: unknown) => { apiKey.value = String(v ?? '') }
          })
        ]),
        h(USwitch, {
          modelValue: persist.value,
          label: copy.byokPersist,
          'onUpdate:modelValue': (v: unknown) => { persist.value = v === true }
        }),
        error.value ? h(UAlert, { color: 'error', variant: 'soft', title: error.value }) : null,
        h('p', { class: 'nuxt-byok-hint' }, copy.byokSecurity),
        h('div', { class: 'nuxt-btn-row' }, [
          h(UButton, { color: 'primary', onClick: submit }, () => copy.byokSave),
          props.initial
            ? h(UButton, { variant: 'outline', color: 'neutral', onClick: () => emit('cleared') }, () => copy.byokClear)
            : null
        ])
      ])
    }
  }
})

export const NuxtInspectorOverlay = defineComponent({
  name: 'NuxtInspectorOverlay',
  props: {
    panel: { type: Object as PropType<NuxtInspectorPanel | null>, default: null },
    locale: { type: String as PropType<Locale>, required: true }
  },
  emits: ['close'],
  setup(props, { emit }) {
    const copied = ref('')
    return () => {
      if (!props.panel) return null
      const panel = props.panel
      const copy = playgroundCopy[props.locale]
      const raw = panel.messages ? JSON.stringify(panel.messages, null, 2) : (panel.content ?? '')

      async function copyRaw() {
        try {
          await navigator.clipboard.writeText(raw)
          copied.value = copy.copied
          setTimeout(() => {
            copied.value = ''
          }, 1600)
        } catch {
          copied.value = copy.copyManual
        }
      }

      return h('div', {
        class: 'nuxt-overlay-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': panel.title,
        onClick: (e: MouseEvent) => { if (e.target === e.currentTarget) emit('close') }
      }, [
        h('div', { class: 'nuxt-drawer' }, [
          h('div', { class: 'nuxt-drawer-head' }, [
            h('strong', panel.title),
            h('div', { class: 'nuxt-btn-row' }, [
              !panel.blogExport && raw
                ? h(UButton, { size: 'xs', variant: 'outline', color: 'neutral', onClick: () => void copyRaw() },
                  () => copied.value || (panel.messages ? copy.copyMessagesJson : copy.copy))
                : null,
              h(UButton, { size: 'xs', variant: 'ghost', color: 'neutral', onClick: () => emit('close') }, () => copy.close)
            ])
          ]),
          h('div', { class: 'nuxt-drawer-body' }, [
            panel.blogExport
              ? h(VueBlogExportPanel, { target: panel.blogExport, locale: props.locale, codeClass: 'nuxt-code' })
              : panel.messages
                ? h('div', { class: 'nuxt-messages' }, panel.messages.map((msg, idx) =>
                  h('div', { key: idx, class: 'nuxt-message-item' }, [
                    h(UBadge, { color: 'neutral', variant: 'soft' }, () => msg.role),
                    h('pre', { class: 'nuxt-code' }, msg.content)
                  ])))
                : h('pre', { class: 'nuxt-code' }, raw)
          ])
        ])
      ])
    }
  }
})
