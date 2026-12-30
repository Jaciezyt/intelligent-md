import { defineComponent, h, reactive, ref, type PropType } from 'vue'
import {
  ElAlert,
  ElButton,
  ElCard,
  ElForm,
  ElFormItem,
  ElInput,
  ElSpace,
  ElSwitch,
  ElText
} from 'element-plus'
import { getByokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'

function renderByokBody(options: {
  form: ByokConfig
  locale: Locale
  error: string
  hasInitial: boolean
  onClearError: () => void
  onSubmit: () => void
  onClear: () => void
}) {
  const { form, locale, error, hasInitial, onClearError, onSubmit, onClear } = options
  const copy = playgroundCopy[locale]
  const presets = getByokPresets(locale)
  return [
    h(ElSpace, { wrap: true, class: 'byok-presets' }, () => presets.map(preset =>
      h(ElButton, {
        size: 'small',
        round: true,
        onClick() {
          form.baseUrl = preset.baseUrl
          form.model = preset.model
          onClearError()
        }
      }, () => preset.label))),
    h(ElForm, {
      labelPosition: 'top',
      onSubmit(e: Event) {
        e.preventDefault()
        onSubmit()
      }
    }, () => [
      h(ElFormItem, { label: copy.byokUrlLabel }, () =>
        h(ElInput, {
          modelValue: form.baseUrl,
          placeholder: 'https://api.openai.com/v1',
          'onUpdate:modelValue': (v: string) => { form.baseUrl = v }
        })),
      h(ElFormItem, { label: copy.byokModelLabel }, () =>
        h(ElInput, {
          modelValue: form.model,
          placeholder: 'gpt-4o-mini',
          'onUpdate:modelValue': (v: string) => { form.model = v }
        })),
      h(ElFormItem, { label: copy.byokKeyLabel }, () =>
        h(ElInput, {
          type: 'password',
          showPassword: true,
          autocomplete: 'off',
          modelValue: form.apiKey,
          placeholder: 'sk-...',
          'onUpdate:modelValue': (v: string) => { form.apiKey = v }
        })),
      h(ElFormItem, null, () =>
        h(ElSwitch, {
          modelValue: form.persist,
          activeText: copy.byokPersist,
          'onUpdate:modelValue': (v: string | number | boolean) => { form.persist = Boolean(v) }
        })),
      error && h(ElAlert, { title: error, type: 'error', showIcon: true, closable: false, class: 'byok-error' }),
      h('div', { class: 'byok-actions' }, [
        hasInitial && h(ElButton, { onClick: onClear }, () => copy.byokClear),
        h(ElButton, { type: 'primary', nativeType: 'submit' }, () => copy.byokSave)
      ])
    ]),
    h(ElText, { size: 'small', type: 'info' }, () => copy.byokSecurity)
  ]
}

export const ElementByokForm = defineComponent({
  name: 'ElementByokForm',
  props: {
    initial: { type: Object as PropType<ByokConfig | null>, default: null },
    locale: { type: String as PropType<Locale>, default: 'zh' },
    inline: Boolean
  },
  emits: ['save', 'clear'],
  setup(props, { emit }) {
    const form = reactive<ByokConfig>({
      baseUrl: props.initial?.baseUrl ?? 'https://api.openai.com/v1',
      model: props.initial?.model ?? 'gpt-4o-mini',
      apiKey: props.initial?.apiKey ?? '',
      persist: props.initial?.persist ?? false
    })
    const error = ref('')

    function submit() {
      const problem = validateByok(form, props.locale)
      if (problem) {
        error.value = problem
        return
      }
      error.value = ''
      emit('save', { ...form })
    }

    const body = () => renderByokBody({
      form,
      locale: props.locale,
      error: error.value,
      hasInitial: !!props.initial,
      onClearError: () => { error.value = '' },
      onSubmit: submit,
      onClear: () => emit('clear')
    })

    return () => {
      const copy = playgroundCopy[props.locale]
      return props.inline
        ? h('div', { class: 'byok-wrap' }, [
          h(ElCard, null, {
            header: () => h(ElText, { tag: 'strong' }, () => copy.byokInlineTitle),
            default: body
          })
        ])
        : h('div', { class: 'byok-modal-body' }, body())
    }
  }
})
