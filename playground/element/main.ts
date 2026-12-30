import { computed, createApp, h, nextTick, ref, shallowRef, watchEffect } from 'vue'
import {
  ElAlert,
  ElButton,
  ElCard,
  ElCol,
  ElConfigProvider,
  ElContainer,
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
import enLocale from 'element-plus/es/locale/lang/en.mjs'
import zhCn from 'element-plus/es/locale/lang/zh-cn.mjs'
import {
  CopyDocument,
  Document,
  EditPen,
  Key,
  Moon,
  Plus,
  Position,
  Refresh,
  RefreshLeft,
  Sunny,
  Tickets,
  VideoPause,
  VideoPlay,
  View
} from '@element-plus/icons-vue'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'
import type { ByokConfig } from '../shared/byok.ts'
import { createConversation, localModel, type Turn } from '../shared/conversation.ts'
import { buildLocaleHref, setLocale, syncLocaleFromLocation, type Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo-vue.ts'
import { playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { createSamples, docsHref, homeHref } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { ElementByokForm } from './byok.ts'
import { getElementRuntime } from './catalog.ts'
import { example, samples, topics } from './examples.ts'
import { renderInspector, type ElementPanel } from './inspector.ts'
import { samplePicker } from './picker.ts'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@intelligent-md/preset-element-plus/style.css'
import './style.css'

document.body.className = 'element-page'
const fixture = import.meta.env.MODE === 'chat-fixture'
const focusComposer = () => document.getElementById('composer')?.focus()
const thread = shallowRef<ScrollbarInstance>()
const locale = ref<Locale>(syncLocaleFromLocation())
const theme = ref<Theme>(initTheme())
const copyText = computed(() => playgroundCopy[locale.value])

watchEffect(() => {
  document.title = copyText.value.elementTitle
})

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
} = createConversation(
  () => getElementRuntime(locale.value),
  () => thread.value?.wrapRef,
  undefined,
  () => ({
    stoppedChat: copyText.value.stoppedChat,
    stoppedReplay: copyText.value.stoppedReplay,
    failed: copyText.value.requestFailed
  })
)

const documents = createSamples(samples, example)
const sample = ref(Math.max(0, documents.preset))
const documentKey = computed(() => format.value + sample.value)
const source = ref('')
const panel = shallowRef<ElementPanel>()
const byokOpen = ref(false)
const row = { justify: 'space-between', align: 'middle' } as const

function preview(value = documents.read(sample.value, format.value), stream = false) {
  source.value = value
  void send(samples[sample.value][1], value, !stream)
}

function switchLocale(next: Locale) {
  if (next === locale.value) return
  history.replaceState(null, '', buildLocaleHref(next))
  setLocale(next)
  locale.value = next
  if (!connected.value && !loading.value) preview(source.value)
}

function toggleTheme() {
  theme.value = applyTheme(theme.value === 'dark' ? 'light' : 'dark')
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
    ElMessage.success(copyText.value.copied)
  } catch {
    ElMessage.warning(copyText.value.copyWarning)
  }
}

function header() {
  const currentLocale = locale.value
  const text = copyText.value
  return h(ElHeader, { height: 'auto' }, () => h(ElRow, { ...row, class: 'bar' }, () => [
    h(ElSpace, { size: 16, wrap: true }, () => [
      h(ElLink, { href: homeHref(), underline: 'never', class: 'brand' }, () => [
        h(ElIcon, { size: 22, color: 'var(--el-text-color-primary)' }, () => h(BrandLogo, { size: 22 })), 'intelligent-md'
      ]),
      h('nav', { class: 'top-nav', 'aria-label': text.navAria }, [
        h('a', { href: docsHref(), class: 'nav-link' }, text.docs)
      ])
    ]),
    h(ElSpace, { size: 8, wrap: true }, () => [
      h(ElButton, {
        text: true,
        size: 'small',
        class: 'locale-btn',
        'aria-label': text.localeLabel,
        onClick: () => switchLocale(currentLocale === 'zh' ? 'en' : 'zh')
      }, () => currentLocale === 'zh' ? 'EN' : '中文'),
      h(ElButton, {
        text: true,
        circle: true,
        icon: theme.value === 'dark' ? Sunny : Moon,
        'aria-label': theme.value === 'dark' ? text.toLight : text.toDark,
        onClick: toggleTheme
      }),
      h(ElSegmented, {
        ariaLabel: text.modeLabel,
        modelValue: connected.value,
        options: [
          { label: text.modeEditor, value: false },
          { label: fixture ? text.modeChatProxy : text.modeChatLive, value: true }
        ],
        'onUpdate:modelValue': (value: unknown) => switchMode(value === true)
      })
    ])
  ]))
}

function toolbar() {
  const text = copyText.value
  const currentTitle = sampleTitle('element', samples[sample.value][2], samples[sample.value][0], locale.value)
  return h(ElRow, { ...row, class: 'toolbar' }, () => [
    connected.value
      ? h(ElSpace, () => [
        h(ElButton, { icon: Plus, onClick: clear }, () => text.newChat),
        sourceMode.value !== 'proxy' && h(ElButton, { icon: Key, onClick: () => { byokOpen.value = true } },
          () => byok.value ? text.credentials : text.setCredentials),
        model.value && h(ElText, { type: 'info', class: 'model' },
          () => (sourceMode.value === 'byok' ? 'BYOK · ' : '') + model.value)
      ])
      : samplePicker(sample.value, !!loading.value, selectSample, locale.value),
    h(ElSpace, { size: 12 }, () => [
      turns.length > 0 && h(ElButton, {
        icon: Document,
        type: 'primary',
        plain: true,
        disabled: !!loading.value || (!connected.value && !source.value.trim()),
        onClick() {
          const activeTurn = connected.value ? turns.at(-1)! : turns[0]
          panel.value = {
            title: text.exportTitle,
            content: '',
            blogExport: {
              session: activeTurn.session,
              format: activeTurn.format,
              title: connected.value ? activeTurn.question : currentTitle
            }
          }
        }
      }, () => text.exportBlog),
      h(ElButton, { icon: Tickets, text: true, onClick() {
        const schema = JSON.parse(getElementRuntime(locale.value).generatePrompt({ format: format.value }))
        panel.value = { title: text.contractTitle(format.value.toUpperCase()), content: JSON.stringify(schema, null, 2) }
      } }, () => text.contract),
      h(ElSegmented, {
        ariaLabel: text.formatLabel,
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
  const text = copyText.value
  const currentTitle = sampleTitle('element', samples[sample.value][2], samples[sample.value][0], locale.value)
  return h(ElRow, { key: documentKey.value, gutter: 20, class: 'panes' }, () => [
    h(ElCol, { xs: 24, sm: 12 }, () => h(ElCard, { class: 'pane', bodyClass: 'editor' }, {
      header: () => h(ElRow, row, () => [
        h(ElSpace, () => [h(ElIcon, () => h(EditPen)), h(ElText, { tag: 'strong' }, () => text.sourceHeading)]),
        h(ElSpace, { size: 16 }, () => [
          h(ElButton, {
            link: true,
            icon: RefreshLeft,
            disabled: busy,
            onClick() {
              documents.write(sample.value, format.value)
              preview()
            }
          }, () => text.reset),
          h(ElButton, { link: true, icon: CopyDocument, onClick: () => copy(source.value) }, () => text.copy),
          turns[0] && h(ElButton, {
            link: true,
            icon: Document,
            disabled: busy || !source.value.trim(),
            onClick() {
              panel.value = {
                title: text.exportTitle,
                content: '',
                blogExport: { session: turns[0].session, format: format.value, title: currentTitle }
              }
            }
          }, () => text.exportBlog)
        ])
      ]),
      default: () => h(ElInput, {
        type: 'textarea',
        ariaLabel: text.sourceAria,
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
        h(ElSpace, () => [h(ElIcon, () => h(View)), h(ElText, { tag: 'strong' }, () => text.previewHeading)]),
        busy ? h(ElButton, { icon: VideoPause, onClick: () => loading.value?.abort() }, () => text.stopReplay)
          : h(ElButton, { icon: VideoPlay, type: 'primary', disabled: !source.value.trim(), onClick: () => preview(source.value, true) }, () => text.replay)
      ]),
      default: () => source.value.trim() ? documentView(turns[0]) : h(ElEmpty, { description: text.emptyPreview })
    }))
  ])
}

function reply(turn: Turn, last: boolean) {
  const busy = last && !!loading.value
  const text = copyText.value
  const title = text.rawSource(turn.format.toUpperCase())
  return h(ElCard, { key: turn.id }, {
    header: () => h(ElText, { tag: 'strong', class: 'question' }, () => turn.question),
    default: () => [
      busy && h(ElTag, { role: 'status' }, () => turn.source ? text.generating : text.waiting),
      ...documentView(turn)
    ],
    footer: () => h(ElSpace, { size: 16, wrap: true }, () => [
      turn.prompt && h(ElButton, { link: true, type: 'primary', icon: Tickets, onClick() {
        panel.value = { title: text.actualPrompt, content: JSON.stringify(turn.prompt, null, 2), messages: turn.prompt }
      } }, () => text.actualPrompt),
      !busy && h(ElButton, { link: true, icon: Document, onClick() { panel.value = { title, content: turn.source } } }, () => title),
      !busy && h(ElButton, {
        link: true,
        icon: CopyDocument,
        onClick() {
          panel.value = {
            title: text.exportTitle,
            content: '',
            blogExport: { session: turn.session, format: turn.format, title: turn.question }
          }
        }
      }, () => text.exportBlog),
      last && !busy && h(ElButton, { link: true, icon: Refresh, onClick: regenerate }, () => text.regenerate)
    ])
  })
}

function chatView() {
  const text = copyText.value
  if (!model.value) {
    return h(ElementByokForm, {
      inline: true,
      initial: byok.value,
      locale: locale.value,
      onSave(config: ByokConfig) {
        setCredentials(config)
        void nextTick(focusComposer)
      }
    })
  }
  let hint: string = text.hintProxy
  if (sourceMode.value === 'byok') hint = text.hintByok
  else if (fixture) hint = text.hintFixture

  return [
    h(ElScrollbar, { ref: thread, class: 'thread' }, () => turns.length
      ? turns.map((turn, i) => reply(turn, i === turns.length - 1))
      : h(ElEmpty, { description: text.chatEmptyDesc, imageSize: 108 })),
    h(ElFooter, { height: 'auto' }, () => [
      h(ElSpace, { wrap: true }, () => topics.map(([label, question, id]) =>
        h(ElButton, {
          size: 'small',
          onClick() {
            draft.value = question
            focusComposer()
          }
        }, () => sampleTitle('element', id, label, locale.value)))),
      h(ElRow, { align: 'middle' }, () => [
        h(ElInput, {
          id: 'composer',
          type: 'textarea',
          autosize: { minRows: 2, maxRows: 6 },
          resize: 'none',
          maxlength: 8000,
          ariaLabel: text.messageAria,
          placeholder: text.messagePlaceholder,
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
          ? h(ElButton, { icon: VideoPause, onClick: () => loading.value?.abort() }, () => text.stopGenerate)
          : h(ElButton, { type: 'primary', icon: Position, disabled: !draft.value.trim(), onClick: () => send(draft.value) }, () => text.send)
      ]),
      h(ElText, { size: 'small', type: 'info' }, () => hint)
    ])
  ]
}

const app = createApp({
  render: () => h(ElConfigProvider, { locale: locale.value === 'zh' ? zhCn : enLocale, card: { shadow: 'never' } }, () => [
    h(ElContainer, { direction: 'vertical' }, () => [
      header(),
      h(ElMain, { class: { conversation: connected.value } }, () => [
        toolbar(), connected.value ? chatView() : editor()
      ])
    ]),
    ...renderInspector({
      panel,
      byokOpen,
      byok,
      locale,
      copy,
      onSaveByok(config: ByokConfig) {
        setCredentials(config)
        byokOpen.value = false
        void nextTick(focusComposer)
      },
      onClearByok() {
        removeCredentials()
        byokOpen.value = false
      }
    })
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
