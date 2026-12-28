import { defineComponent, h, reactive, ref, type PropType } from 'vue'
import { Separator, SwitchRoot, SwitchThumb } from 'reka-ui'
import { byokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'

export const RekaByokForm = defineComponent({
  name: 'RekaByokForm',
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

    function submit(event: Event) {
      event.preventDefault()
      const problem = validateByok(form)
      if (problem) {
        error.value = problem
        return
      }
      error.value = ''
      emit('save', { ...form })
    }

    return () => h('form', { class: ['rk-byok-form', props.inline && 'rk-card'], onSubmit: submit }, [
      props.inline && h('div', { class: 'rk-byok-head' }, [
        h('h2', '连接 OpenAI 兼容模型'),
        h('p', '当前未检测到本机代理。填写你自己的模型凭据即可在浏览器直连测试，或在本地运行 pnpm dev:chat / 配置 .env.local。')
      ]),
      h('div', { class: 'rk-presets' }, byokPresets.map(preset =>
        h('button', {
          type: 'button',
          class: 'rk-chip',
          onClick() {
            form.baseUrl = preset.baseUrl
            form.model = preset.model
            error.value = ''
          }
        }, preset.label))),
      h('label', { class: 'rk-field' }, [
        h('span', '接口地址（Base URL）'),
        h('input', {
          type: 'url',
          placeholder: 'https://api.openai.com/v1',
          value: form.baseUrl,
          onInput: (e: Event) => { form.baseUrl = (e.target as HTMLInputElement).value }
        })
      ]),
      h('label', { class: 'rk-field' }, [
        h('span', '模型名称（Model）'),
        h('input', {
          type: 'text',
          placeholder: 'gpt-4o-mini',
          value: form.model,
          onInput: (e: Event) => { form.model = (e.target as HTMLInputElement).value }
        })
      ]),
      h('label', { class: 'rk-field' }, [
        h('span', 'API Key（本机 Ollama 可留空）'),
        h('input', {
          type: 'password',
          autocomplete: 'off',
          placeholder: 'sk-...',
          value: form.apiKey,
          onInput: (e: Event) => { form.apiKey = (e.target as HTMLInputElement).value }
        })
      ]),
      h('label', { class: 'rk-choice rk-switch-row' }, [
        h(SwitchRoot, {
          class: 'rk-switch',
          modelValue: form.persist,
          'onUpdate:modelValue': (value: unknown) => { form.persist = Boolean(value) }
        }, () => h(SwitchThumb, { class: 'rk-switch-thumb' })),
        h('span', '仅在当前标签页保留凭据（sessionStorage，关闭标签页自动清除）')
      ]),
      error.value && h('p', { class: 'rk-alert', role: 'alert' }, error.value),
      h(Separator, { class: 'rk-sep', decorative: true }),
      h('div', { class: 'rk-byok-actions' }, [
        props.initial && h('button', {
          type: 'button',
          class: 'rk-btn rk-btn-ghost',
          onClick: () => emit('clear')
        }, '清除凭据'),
        h('button', { type: 'submit', class: 'rk-btn rk-btn-primary' }, '保存并连接')
      ]),
      h('small', { class: 'rk-note' }, '安全提示：密钥仅在你的浏览器内存中用于直连你填写的接口，不会经过第三方服务器。')
    ])
  }
})
