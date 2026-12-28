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
import { byokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'

export const ElementByokForm = defineComponent({
  name: 'ElementByokForm',
  props: {
    initial: { type: Object as PropType<ByokConfig | null>, default: null },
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
      const problem = validateByok(form)
      if (problem) {
        error.value = problem
        return
      }
      error.value = ''
      emit('save', { ...form })
    }

    const body = () => [
      h(ElSpace, { wrap: true, class: 'byok-presets' }, () => byokPresets.map(preset =>
        h(ElButton, {
          size: 'small',
          round: true,
          onClick() {
            form.baseUrl = preset.baseUrl
            form.model = preset.model
            error.value = ''
          }
        }, () => preset.label))),
      h(ElForm, {
        labelPosition: 'top',
        onSubmit(e: Event) {
          e.preventDefault()
          submit()
        }
      }, () => [
        h(ElFormItem, { label: '接口地址（Base URL）' }, () =>
          h(ElInput, {
            modelValue: form.baseUrl,
            placeholder: 'https://api.openai.com/v1',
            'onUpdate:modelValue': (v: string) => { form.baseUrl = v }
          })),
        h(ElFormItem, { label: '模型名称（Model）' }, () =>
          h(ElInput, {
            modelValue: form.model,
            placeholder: 'gpt-4o-mini',
            'onUpdate:modelValue': (v: string) => { form.model = v }
          })),
        h(ElFormItem, { label: 'API Key（本机 Ollama 可留空）' }, () =>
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
            activeText: '在当前标签页保留凭据（sessionStorage）',
            'onUpdate:modelValue': (v: string | number | boolean) => { form.persist = Boolean(v) }
          })),
        error.value && h(ElAlert, { title: error.value, type: 'error', showIcon: true, closable: false, class: 'byok-error' }),
        h('div', { class: 'byok-actions' }, [
          props.initial && h(ElButton, { onClick: () => emit('clear') }, () => '清除凭据'),
          h(ElButton, { type: 'primary', nativeType: 'submit' }, () => '保存并连接')
        ])
      ]),
      h(ElText, { size: 'small', type: 'info' }, () =>
        '安全提示：密钥仅在浏览器内用于直连你填写的接口地址。本地开发也可运行 pnpm dev:chat 或配置 .env.local 启用代理。')
    ]

    return () => props.inline
      ? h('div', { class: 'byok-wrap' }, [
        h(ElCard, null, {
          header: () => h(ElText, { tag: 'strong' }, () => '连接 OpenAI 兼容模型'),
          default: body
        })
      ])
      : h('div', { class: 'byok-modal-body' }, body())
  }
})
