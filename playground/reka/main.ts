import { computed, createApp, h, nextTick, ref, shallowRef } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  TabsList,
  TabsRoot,
  TabsTrigger
} from 'reka-ui'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'
import type { ByokConfig } from '../shared/byok.ts'
import { createConversation, localModel, type Turn } from '../shared/conversation.ts'
import type { BlogExportTarget } from '../shared/export.ts'
import { BrandLogo } from '../shared/logo-vue.ts'
import { createSamples, demoHref, docsHref, libraries } from '../shared/playground.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { VueBlogExportPanel } from '../shared/vue-export-panel.ts'
import { RekaByokForm } from './byok-panel.ts'
import { runtime, swapSliderProvider } from './catalog.ts'
import { example, samples, topics } from './examples.ts'
import '@intelligent-md/preset-reka/style.css'
import './style.css'

document.title = 'Reka UI Playground · intelligent-md'
document.body.className = 'reka-page'

const fixture = import.meta.env.MODE === 'chat-fixture'
const focusComposer = () => document.getElementById('composer')?.focus()
const thread = shallowRef<HTMLElement>()
const {
  format,
  proxyModel,
  model,
  byok,
  sourceMode,
  connected,
  loading,
  draft,
  turns,
  setCredentials,
  removeCredentials,
  clear,
  send,
  regenerate
} = createConversation(runtime, () => thread.value, { zoom: 12 })

const documents = createSamples(samples, example)
const sample = ref(Math.max(0, documents.preset))
const documentKey = computed(() => format.value + sample.value)
const source = ref('')
const panel = shallowRef<{ title: string; content: string; messages?: PromptMessage[]; blogExport?: BlogExportTarget }>()
const byokOpen = ref(false)
const usingElementSlider = ref(false)
const swapping = ref(false)
const copyState = ref('')

function preview(value = documents.read(sample.value, format.value), stream = false) {
  source.value = value
  void send(samples[sample.value][1], value, !stream)
}

function switchMode(live: boolean) {
  if (live === connected.value) return
  clear()
  connected.value = live
  if (live) {
    draft.value = topics[sample.value]?.[1] ?? ''
    void nextTick(focusComposer)
  } else preview()
  documents.navigate(sample.value, format.value, live)
}

function selectSample(index: number) {
  sample.value = index
  documents.navigate(sample.value, format.value, connected.value)
  preview(undefined, samples[index][2] === 'stream')
}

function changeFormat(value: 'mdx' | 'mdc') {
  if (value === format.value || loading.value) return
  format.value = value
  if (connected.value) documents.navigate(sample.value, format.value, connected.value)
  else selectSample(sample.value)
}

function reset() {
  documents.write(sample.value, format.value)
  preview()
}

function edit(value: string) {
  documents.write(sample.value, format.value, value)
  preview(value)
}

async function toggleSliderLibrary() {
  if (swapping.value) return
  swapping.value = true
  try {
    const next = !usingElementSlider.value
    await swapSliderProvider(next)
    usingElementSlider.value = next
  } finally {
    swapping.value = false
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copyState.value = '已复制'
  } catch {
    copyState.value = '请手动复制'
  }
  setTimeout(() => {
    copyState.value = ''
  }, 1800)
}

function inspectContract() {
  const schema = JSON.parse(runtime.generatePrompt({ format: format.value }))
  panel.value = { title: format.value.toUpperCase() + ' 组件契约', content: JSON.stringify(schema, null, 2) }
}

function renderHeader() {
  return h('header', { class: 'rk-header' }, [
    h('div', { class: 'rk-bar' }, [
      h('div', { class: 'rk-brand-group' }, [
        h('a', { href: './', class: 'rk-brand' }, [h(BrandLogo, { size: 21 }), 'intelligent-md']),
        h('nav', { class: 'rk-lib-nav', 'aria-label': 'UI 库切换' }, [
          ...libraries.map(lib =>
            h('a', {
              href: demoHref(lib.id, { chat: connected.value, format: format.value }),
              class: ['rk-lib-link', lib.id === 'reka' && 'is-active'],
              'aria-current': lib.id === 'reka' ? 'page' : undefined
            }, lib.label)),
          h('a', { href: docsHref(), class: 'rk-lib-link' }, '文档')
        ])
      ]),
      h(TabsRoot, {
        class: 'rk-segmented',
        modelValue: connected.value ? 'chat' : 'editor',
        'onUpdate:modelValue': (val: string | number) => switchMode(val === 'chat')
      }, () => h(TabsList, { class: 'rk-seg-list', 'aria-label': '模式' }, () => [
        h(TabsTrigger, { class: 'rk-seg-item', value: 'editor' }, () => '示例编辑'),
        h(TabsTrigger, { class: 'rk-seg-item', value: 'chat' }, () => fixture ? '本地对话' : '模型对话')
      ]))
    ])
  ])
}

function renderPicker() {
  const busy = !!loading.value
  return h('div', { class: 'rk-picker' }, [
    h(SelectRoot, {
      modelValue: String(sample.value),
      disabled: busy,
      'onUpdate:modelValue': (val: unknown) => selectSample(Number(val))
    }, () => [
      h(SelectTrigger, { class: 'rk-select-trigger', 'aria-label': '示例话题' }, () => [
        h(SelectValue, { placeholder: '选择示例' }),
        h('span', { class: 'rk-caret', 'aria-hidden': 'true' }, '▾')
      ]),
      h(SelectPortal, () => h(SelectContent, { class: 'rk-select-content', position: 'popper', sideOffset: 6 }, () =>
        h(SelectViewport, { class: 'rk-select-viewport' }, () =>
          samples.map(([label, , id], index) =>
            h(SelectItem, { key: id, value: String(index), class: 'rk-select-item' }, () =>
              h(SelectItemText, () => label))))))
    ]),
    h('button', {
      type: 'button',
      class: 'rk-btn rk-btn-icon',
      'aria-label': '上一个示例',
      disabled: busy || sample.value === 0,
      onClick: () => selectSample(sample.value - 1)
    }, '←'),
    h('button', {
      type: 'button',
      class: 'rk-btn rk-btn-icon',
      'aria-label': '下一个示例',
      disabled: busy || sample.value === samples.length - 1,
      onClick: () => selectSample(sample.value + 1)
    }, '→'),
    h('span', { class: 'rk-count' }, `${sample.value + 1} / ${samples.length}`)
  ])
}

function renderToolbar() {
  const busy = !!loading.value
  return h('div', { class: 'rk-toolbar' }, [
    connected.value
      ? h('div', { class: 'rk-toolbar-left' }, [
        h('button', { type: 'button', class: 'rk-btn', onClick: clear }, '新对话'),
        sourceMode.value !== 'proxy' && h('button', {
          type: 'button',
          class: 'rk-btn rk-btn-ghost',
          onClick: () => { byokOpen.value = true }
        }, byok.value ? '模型凭据' : '配置凭据'),
        model.value && h('span', { class: 'rk-model-tag' },
          (sourceMode.value === 'byok' ? 'BYOK · ' : '') + model.value)
      ])
      : renderPicker(),
    h('div', { class: 'rk-toolbar-right' }, [
      h('button', {
        type: 'button',
        class: 'rk-btn rk-btn-ghost',
        disabled: swapping.value,
        onClick: toggleSliderLibrary
      }, usingElementSlider.value ? '滑块：Element Plus ⇄ Reka' : '滑块：Reka UI ⇄ Element'),
      turns.length > 0 && h('button', {
        type: 'button',
        class: 'rk-btn',
        disabled: busy || (!connected.value && !source.value.trim()),
        onClick() {
          const activeTurn = connected.value ? turns.at(-1)! : turns[0]
          panel.value = {
            title: '导出博客 MDX / MDC',
            content: '',
            blogExport: {
              session: activeTurn.session,
              format: activeTurn.format,
              title: connected.value ? activeTurn.question : samples[sample.value][0]
            }
          }
        }
      }, '导出博客'),
      h('button', { type: 'button', class: 'rk-btn rk-btn-ghost', onClick: inspectContract }, '组件契约'),
      h(TabsRoot, {
        class: 'rk-segmented',
        modelValue: format.value,
        'onUpdate:modelValue': (val: string | number) => changeFormat(val === 'mdc' ? 'mdc' : 'mdx')
      }, () => h(TabsList, { class: 'rk-seg-list', 'aria-label': '文档格式' }, () => [
        h(TabsTrigger, { class: 'rk-seg-item', value: 'mdx', disabled: busy }, () => 'MDX'),
        h(TabsTrigger, { class: 'rk-seg-item', value: 'mdc', disabled: busy }, () => 'MDC')
      ]))
    ])
  ])
}

function renderDoc(turn: Turn) {
  return [
    h(IntelligentMarkdown, { key: turn.id, session: turn.session }, turn.slots),
    turn.error && h('div', { class: 'rk-alert', role: 'alert' }, turn.error),
    ...turn.diagnostics.map(text => h('div', { class: 'rk-alert', role: 'alert' }, text))
  ]
}

function renderEditor() {
  const busy = !!loading.value
  return h('div', { key: documentKey.value, class: 'rk-panes' }, [
    h('section', { class: 'rk-pane' }, [
      h('div', { class: 'rk-pane-head' }, [
        h('strong', '源码'),
        h('div', { class: 'rk-pane-actions' }, [
          h('button', { type: 'button', class: 'rk-btn rk-btn-ghost', disabled: busy, onClick: reset }, '重置'),
          h('button', { type: 'button', class: 'rk-btn rk-btn-ghost', onClick: () => copyText(source.value) }, copyState.value || '复制'),
          turns[0] && h('button', {
            type: 'button',
            class: 'rk-btn rk-btn-ghost',
            disabled: busy || !source.value.trim(),
            onClick() {
              panel.value = {
                title: '导出博客 MDX / MDC',
                content: '',
                blogExport: { session: turns[0].session, format: format.value, title: samples[sample.value][0] }
              }
            }
          }, '导出博客')
        ])
      ]),
      h('textarea', {
        class: 'rk-editor',
        'aria-label': '文档源码',
        value: source.value,
        readOnly: busy,
        spellcheck: false,
        onInput: (e: Event) => edit((e.target as HTMLTextAreaElement).value)
      })
    ]),
    h('section', { class: 'rk-pane' }, [
      h('div', { class: 'rk-pane-head' }, [
        h('strong', '实时预览'),
        busy
          ? h('button', { type: 'button', class: 'rk-btn', onClick: () => loading.value?.abort() }, '停止回放')
          : h('button', {
            type: 'button',
            class: 'rk-btn rk-btn-primary',
            disabled: !source.value.trim(),
            onClick: () => preview(source.value, true)
          }, '流式回放')
      ]),
      h('div', { class: 'rk-preview' },
        source.value.trim() && turns[0] ? renderDoc(turns[0]) : h('p', { class: 'rk-empty' }, '输入源码开始预览'))
    ])
  ])
}

function renderReply(turn: Turn, last: boolean) {
  const busy = last && !!loading.value
  const title = turn.format.toUpperCase() + ' 原文'
  return h('article', { key: turn.id, class: 'rk-turn-card' }, [
    h('h2', { class: 'rk-question' }, turn.question),
    busy && h('span', { class: 'rk-status-pill', role: 'status' }, turn.source ? '生成中…' : '等待响应…'),
    ...renderDoc(turn),
    h('div', { class: 'rk-turn-actions' }, [
      turn.prompt && h('button', {
        type: 'button',
        class: 'rk-btn rk-btn-ghost',
        onClick() {
          panel.value = { title: '实际 Prompt', content: JSON.stringify(turn.prompt, null, 2), messages: turn.prompt }
        }
      }, '实际 Prompt'),
      !busy && h('button', {
        type: 'button',
        class: 'rk-btn rk-btn-ghost',
        onClick() { panel.value = { title, content: turn.source } }
      }, title),
      !busy && h('button', {
        type: 'button',
        class: 'rk-btn rk-btn-ghost',
        onClick() {
          panel.value = {
            title: '导出博客 MDX / MDC',
            content: '',
            blogExport: { session: turn.session, format: turn.format, title: turn.question }
          }
        }
      }, '导出博客'),
      last && !busy && h('button', { type: 'button', class: 'rk-btn rk-btn-ghost', onClick: regenerate }, '重新生成')
    ])
  ])
}

function renderChat() {
  if (!model.value) {
    return h('div', { class: 'rk-byok-wrap' }, [
      h(RekaByokForm, {
        inline: true,
        initial: byok.value,
        onSave(config: ByokConfig) {
          setCredentials(config)
          void nextTick(focusComposer)
        }
      })
    ])
  }
  return [
    h('div', { ref: thread, class: 'rk-thread' }, turns.length
      ? turns.map((turn, i) => renderReply(turn, i === turns.length - 1))
      : h('div', { class: 'rk-empty-box' }, [
        h('p', '选择下方话题，或直接输入问题。'),
        h('small', '支持多轮对话、流式函数图与 OpenStreetMap 地图互动。')
      ])),
    h('footer', { class: 'rk-composer' }, [
      h('div', { class: 'rk-topics' }, topics.map(([label, question]) =>
        h('button', {
          type: 'button',
          class: 'rk-chip',
          onClick() {
            draft.value = question
            focusComposer()
          }
        }, label))),
      h('div', { class: 'rk-input-row' }, [
        h('textarea', {
          id: 'composer',
          rows: 2,
          maxlength: 8000,
          'aria-label': '消息',
          placeholder: '输入问题，Shift + Enter 换行',
          value: draft.value,
          onInput: (e: Event) => { draft.value = (e.target as HTMLTextAreaElement).value },
          onKeydown(event: KeyboardEvent) {
            if (!event.isComposing && event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void send(draft.value)
            }
          }
        }),
        loading.value
          ? h('button', { type: 'button', class: 'rk-btn', onClick: () => loading.value?.abort() }, '停止生成')
          : h('button', {
            type: 'button',
            class: 'rk-btn rk-btn-primary',
            disabled: !draft.value.trim(),
            onClick: () => send(draft.value)
          }, '发送')
      ]),
      h('small', { class: 'rk-note' }, sourceMode.value === 'byok'
        ? '当前使用你的浏览器自定义凭据直连模型接口'
        : fixture ? '本地模拟仅返回预设内容' : '问题和当前对话历史将发送给本机代理配置的模型')
    ])
  ]
}

function renderDialogBody(data: typeof panel.value) {
  if (data?.blogExport) return [h(VueBlogExportPanel, { target: data.blogExport, codeClass: 'rk-code' })]
  if (data?.messages) {
    return data.messages.flatMap(({ role, content }) => [
      h('span', { class: 'rk-role-tag' }, role),
      h('pre', { class: 'rk-code' }, content)
    ])
  }
  return [h('pre', { class: 'rk-code' }, data?.content ?? '')]
}

function renderDialogs() {
  const data = panel.value
  return [
    h(DialogRoot, {
      open: !!data,
      'onUpdate:open': (open: boolean) => { if (!open) panel.value = undefined }
    }, () => h(DialogPortal, () => [
      h(DialogOverlay, { class: 'rk-dialog-overlay' }),
      h(DialogContent, { class: 'rk-dialog-content' }, () => [
        h('div', { class: 'rk-dialog-head' }, [
          h(DialogTitle, { class: 'rk-dialog-title' }, () => data?.title ?? ''),
          h(DialogClose, { class: 'rk-btn rk-btn-ghost' }, () => '关闭')
        ]),
        h('div', { class: 'rk-dialog-body' }, renderDialogBody(data)),
        data && !data.blogExport && h('div', { class: 'rk-dialog-foot' }, [
          h('button', {
            type: 'button',
            class: 'rk-btn',
            onClick: () => copyText(data.content)
          }, copyState.value || (data.messages ? '复制消息 JSON' : '复制'))
        ])
      ])
    ])),
    h(DialogRoot, {
      open: byokOpen.value,
      'onUpdate:open': (open: boolean) => { byokOpen.value = open }
    }, () => h(DialogPortal, () => [
      h(DialogOverlay, { class: 'rk-dialog-overlay' }),
      h(DialogContent, { class: 'rk-dialog-content rk-dialog-narrow' }, () => [
        h('div', { class: 'rk-dialog-head' }, [
          h(DialogTitle, { class: 'rk-dialog-title' }, () => '模型凭据配置'),
          h(DialogClose, { class: 'rk-btn rk-btn-ghost' }, () => '关闭')
        ]),
        h('div', { class: 'rk-dialog-body' }, [
          h(RekaByokForm, {
            initial: byok.value,
            onSave(config: ByokConfig) {
              setCredentials(config)
              byokOpen.value = false
              void nextTick(focusComposer)
            },
            onClear() {
              removeCredentials()
              byokOpen.value = false
            }
          })
        ])
      ])
    ]))
  ]
}

const app = createApp({
  render: () => [
    h('div', { class: 'rk-shell' }, [
      renderHeader(),
      h('div', { class: ['rk-workspace', connected.value && 'is-chat'] }, [
        renderToolbar(),
        connected.value ? renderChat() : renderEditor()
      ])
    ]),
    ...renderDialogs()
  ]
})

connected.value = documents.live
if (connected.value) draft.value = topics[documents.preset]?.[1] ?? ''
else preview(undefined, documents.stream)
app.mount('main')
void localModel().then(value => {
  proxyModel.value = value
  if (connected.value) void nextTick(focusComposer)
})
window.addEventListener('pagehide', event => {
  if (!event.persisted) {
    clear()
    app.unmount()
  }
})
