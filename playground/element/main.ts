import { computed, createApp, h, nextTick, ref, shallowRef } from 'vue'
import {
  ElAlert,
  ElButton,
  ElCard,
  ElCol,
  ElConfigProvider,
  ElContainer,
  ElDialog,
  ElDrawer,
  ElEmpty,
  ElFooter,
  ElHeader,
  ElIcon,
  ElInput,
  ElLink,
  ElMain,
  ElMessage,
  ElRow,
  ElScrollbar,
  ElSegmented,
  ElSpace,
  ElTag,
  ElText,
  type ScrollbarInstance
} from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn.mjs'
import {
  CopyDocument,
  Document,
  EditPen,
  Key,
  Plus,
  Position,
  Refresh,
  RefreshLeft,
  Tickets,
  VideoPause,
  VideoPlay,
  View
} from '@element-plus/icons-vue'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'
import type { ByokConfig } from '../shared/byok.ts'
import { createConversation, localModel, type Turn } from '../shared/conversation.ts'
import type { BlogExportTarget } from '../shared/export.ts'
import { BrandLogo } from '../shared/logo-vue.ts'
import { createSamples, demoHref, docsHref, libraries } from '../shared/playground.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { VueBlogExportPanel } from '../shared/vue-export-panel.ts'
import { ElementByokForm } from './byok.ts'
import { runtime } from './catalog.ts'
import { example, samples, topics } from './examples.ts'
import { samplePicker } from './picker.ts'
import 'element-plus/dist/index.css'
import '@intelligent-md/preset-element-plus/style.css'
import './style.css'

document.title = 'Element Plus Playground · intelligent-md'
document.body.className = 'element-page'
const fixture = import.meta.env.MODE === 'chat-fixture'
const focusComposer = () => document.getElementById('composer')?.focus()
const thread = shallowRef<ScrollbarInstance>()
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
} = createConversation(runtime, () => thread.value?.wrapRef)
const documents = createSamples(samples, example)
const sample = ref(Math.max(0, documents.preset))
const documentKey = computed(() => format.value + sample.value)
const source = ref('')
const panel = shallowRef<{ title: string; content: string; messages?: PromptMessage[]; blogExport?: BlogExportTarget }>()
const byokOpen = ref(false)
const row = { justify: 'space-between', align: 'middle' } as const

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
  if (value === format.value) return
  format.value = value
  if (connected.value) documents.navigate(sample.value, format.value, connected.value)
  else selectSample(sample.value)
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('无法访问剪贴板，请手动复制。')
  }
}

function inspector() {
  const data = panel.value
  return [
    h(ElDrawer, {
      title: data?.title,
      modelValue: !!data,
      size: 'min(680px, 100%)',
      destroyOnClose: true,
      onClose() { panel.value = undefined }
    }, {
      default: () => {
        if (data?.blogExport) return h(VueBlogExportPanel, { target: data.blogExport, onCopy: copy })
        if (data?.messages) {
          return data.messages.flatMap(({ role, content }) => [
            h(ElTag, { type: role === 'system' ? 'info' : 'primary' }, () => role),
            h(ElText, { tag: 'pre', class: 'code' }, () => content)
          ])
        }
        return h(ElText, { tag: 'pre', class: 'code' }, () => data?.content)
      },
      footer: () => data && !data.blogExport && h(ElButton, { icon: CopyDocument, onClick: () => copy(data.content) },
        () => data.messages ? '复制消息 JSON' : '复制')
    }),
    h(ElDialog, {
      title: '模型凭据配置',
      modelValue: byokOpen.value,
      width: 'min(520px, 92vw)',
      destroyOnClose: true,
      'onUpdate:modelValue': (v: boolean) => { byokOpen.value = v }
    }, () => h(ElementByokForm, {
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
    }))
  ]
}

function header() {
  return h(ElHeader, { height: 'auto' }, () => h(ElRow, { ...row, class: 'bar' }, () => [
    h(ElSpace, { size: 16, wrap: true }, () => [
      h(ElLink, { href: './', underline: 'never', class: 'brand' }, () => [
        h(ElIcon, { size: 22, color: 'var(--el-text-color-primary)' }, () => h(BrandLogo, { size: 22 })), 'intelligent-md'
      ]),
      h('nav', { class: 'lib-nav', 'aria-label': 'UI 库切换' }, [
        ...libraries.map(lib =>
          h('a', {
            href: demoHref(lib.id, { chat: connected.value, format: format.value }),
            class: ['lib-link', lib.id === 'element' && 'is-active'],
            'aria-current': lib.id === 'element' ? 'page' : undefined
          }, lib.label)),
        h('a', { href: docsHref(), class: 'lib-link' }, '文档')
      ])
    ]),
    h(ElSegmented, {
      ariaLabel: '模式',
      modelValue: connected.value,
      options: [{ label: '示例编辑', value: false }, { label: fixture ? '本地对话' : '模型对话', value: true }],
      'onUpdate:modelValue': (value: unknown) => switchMode(value === true)
    })
  ]))
}

function toolbar() {
  return h(ElRow, { ...row, class: 'toolbar' }, () => [
    connected.value
      ? h(ElSpace, () => [
        h(ElButton, { icon: Plus, onClick: clear }, () => '新对话'),
        sourceMode.value !== 'proxy' && h(ElButton, { icon: Key, onClick: () => { byokOpen.value = true } },
          () => byok.value ? '模型凭据' : '配置凭据'),
        model.value && h(ElText, { type: 'info', class: 'model' },
          () => (sourceMode.value === 'byok' ? 'BYOK · ' : '') + model.value)
      ])
      : samplePicker(sample.value, !!loading.value, selectSample),
    h(ElSpace, { size: 12 }, () => [
      turns.length > 0 && h(ElButton, {
        icon: Document,
        type: 'primary',
        plain: true,
        disabled: !!loading.value || (!connected.value && !source.value.trim()),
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
      }, () => '导出博客'),
      h(ElButton, { icon: Tickets, text: true, onClick() {
        const schema = JSON.parse(runtime.generatePrompt({ format: format.value }))
        panel.value = { title: format.value.toUpperCase() + ' 组件契约', content: JSON.stringify(schema, null, 2) }
      } }, () => '组件契约'),
      h(ElSegmented, {
        ariaLabel: '文档格式',
        options: ['MDX', 'MDC'],
        modelValue: format.value.toUpperCase(),
        disabled: !!loading.value,
        'onUpdate:modelValue': (value: unknown) => changeFormat(value === 'MDC' ? 'mdc' : 'mdx')
      })
    ])
  ])
}

function documentView(turn: Turn) {
  return [
    h(IntelligentMarkdown, { key: turn.id, session: turn.session }, turn.slots),
    turn.error && h(ElAlert, { title: turn.error, type: 'warning', showIcon: true, closable: false }),
    ...turn.diagnostics.map(title => h(ElAlert, { title, type: 'warning', showIcon: true, closable: false }))
  ]
}

function editor() {
  const busy = !!loading.value
  return h(ElRow, { key: documentKey.value, gutter: 20, class: 'panes' }, () => [
    h(ElCol, { xs: 24, sm: 12 }, () => h(ElCard, { class: 'pane', bodyClass: 'editor' }, {
      header: () => h(ElRow, row, () => [
        h(ElSpace, () => [h(ElIcon, () => h(EditPen)), h(ElText, { tag: 'strong' }, () => '源码')]),
        h(ElSpace, { size: 16 }, () => [
          h(ElButton, {
            link: true,
            icon: RefreshLeft,
            disabled: busy,
            onClick() {
              documents.write(sample.value, format.value)
              preview()
            }
          }, () => '重置'),
          h(ElButton, { link: true, icon: CopyDocument, onClick: () => copy(source.value) }, () => '复制'),
          turns[0] && h(ElButton, {
            link: true,
            icon: Document,
            disabled: busy || !source.value.trim(),
            onClick() {
              panel.value = {
                title: '导出博客 MDX / MDC',
                content: '',
                blogExport: { session: turns[0].session, format: format.value, title: samples[sample.value][0] }
              }
            }
          }, () => '导出博客')
        ])
      ]),
      default: () => h(ElInput, {
        type: 'textarea',
        ariaLabel: '文档源码',
        modelValue: source.value,
        readonly: busy,
        resize: 'none',
        spellcheck: false,
        'onUpdate:modelValue'(value: string) {
          documents.write(sample.value, format.value, value)
          preview(value)
        }
      })
    })),
    h(ElCol, { xs: 24, sm: 12 }, () => h(ElCard, { class: 'pane', bodyClass: 'preview' }, {
      header: () => h(ElRow, row, () => [
        h(ElSpace, () => [h(ElIcon, () => h(View)), h(ElText, { tag: 'strong' }, () => '实时预览')]),
        busy ? h(ElButton, { icon: VideoPause, onClick: () => loading.value?.abort() }, () => '停止回放')
          : h(ElButton, { icon: VideoPlay, type: 'primary', disabled: !source.value.trim(), onClick: () => preview(source.value, true) }, () => '流式回放')
      ]),
      default: () => source.value.trim() ? documentView(turns[0]) : h(ElEmpty, { description: '输入源码开始预览' })
    }))
  ])
}

function reply(turn: Turn, last: boolean) {
  const busy = last && !!loading.value
  const title = turn.format.toUpperCase() + ' 原文'
  return h(ElCard, { key: turn.id }, {
    header: () => h(ElText, { tag: 'strong', class: 'question' }, () => turn.question),
    default: () => [
      busy && h(ElTag, { role: 'status' }, () => turn.source ? '生成中…' : '等待响应…'),
      ...documentView(turn)
    ],
    footer: () => h(ElSpace, { size: 16, wrap: true }, () => [
      turn.prompt && h(ElButton, { link: true, type: 'primary', icon: Tickets, onClick() {
        panel.value = { title: '实际 Prompt', content: JSON.stringify(turn.prompt, null, 2), messages: turn.prompt }
      } }, () => '实际 Prompt'),
      !busy && h(ElButton, { link: true, icon: Document, onClick() { panel.value = { title, content: turn.source } } }, () => title),
      !busy && h(ElButton, {
        link: true,
        icon: CopyDocument,
        onClick() {
          panel.value = {
            title: '导出博客 MDX / MDC',
            content: '',
            blogExport: { session: turn.session, format: turn.format, title: turn.question }
          }
        }
      }, () => '导出博客'),
      last && !busy && h(ElButton, { link: true, icon: Refresh, onClick: regenerate }, () => '重新生成')
    ])
  })
}

function chatView() {
  if (!model.value) {
    return h(ElementByokForm, {
      inline: true,
      initial: byok.value,
      onSave(config: ByokConfig) {
        setCredentials(config)
        void nextTick(focusComposer)
      }
    })
  }
  return [
    h(ElScrollbar, { ref: thread, class: 'thread' }, () => turns.length
      ? turns.map((turn, i) => reply(turn, i === turns.length - 1))
      : h(ElEmpty, { description: '选择下方话题，或写下你的问题', imageSize: 108 })),
    h(ElFooter, { height: 'auto' }, () => [
      h(ElSpace, { wrap: true }, () => topics.map(([label, question]) =>
        h(ElButton, {
          size: 'small',
          onClick() {
            draft.value = question
            focusComposer()
          }
        }, () => label))),
      h(ElRow, { align: 'middle' }, () => [
        h(ElInput, {
          id: 'composer',
          type: 'textarea',
          autosize: { minRows: 2, maxRows: 6 },
          resize: 'none',
          maxlength: 8000,
          ariaLabel: '消息',
          placeholder: '输入问题，Shift + Enter 换行',
          modelValue: draft.value,
          'onUpdate:modelValue': (value: string) => { draft.value = value },
          onKeydown(event: Event) {
            if (event instanceof KeyboardEvent && !event.isComposing && event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void send(draft.value)
            }
          }
        }),
        loading.value
          ? h(ElButton, { icon: VideoPause, onClick: () => loading.value?.abort() }, () => '停止生成')
          : h(ElButton, { type: 'primary', icon: Position, disabled: !draft.value.trim(), onClick: () => send(draft.value) }, () => '发送')
      ]),
      h(ElText, { size: 'small', type: 'info' }, () => sourceMode.value === 'byok'
        ? '当前使用你的浏览器自定义凭据直连模型接口'
        : fixture ? '本地模拟仅返回预设内容' : '问题和当前对话历史将发送给本机代理配置的模型')
    ])
  ]
}

const app = createApp({
  render: () => h(ElConfigProvider, { locale: zhCn, card: { shadow: 'never' } }, () => [
    h(ElContainer, { direction: 'vertical' }, () => [
      header(),
      h(ElMain, { class: { conversation: connected.value } }, () => [
        toolbar(), connected.value ? chatView() : editor()
      ])
    ]),
    ...inspector()
  ])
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
