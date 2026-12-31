import { computed, createApp, defineComponent, h, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import ui from '@nuxt/ui/vue-plugin'
import UAlert from '@nuxt/ui/components/Alert.vue'
import UApp from '@nuxt/ui/components/App.vue'
import UBadge from '@nuxt/ui/components/Badge.vue'
import UButton from '@nuxt/ui/components/Button.vue'
import UCard from '@nuxt/ui/components/Card.vue'
import UInput from '@nuxt/ui/components/Input.vue'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import '@intelligent-md/vue/math.css'
import './nuxt.css'
import '@intelligent-md/preset-nuxt-ui/style.css'
import '../blur-in.css'
import { createConversation, localModel, type Turn } from '../shared/conversation.ts'
import { buildLocaleHref, setLocale, syncLocaleFromLocation, type Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo-vue.ts'
import { createSamples, docsHref, homeHref } from '../shared/playground.ts'
import { playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { getNuxtUIRuntime } from './catalog.ts'
import { example, samples } from './examples.ts'
import { NuxtByokForm, NuxtInspectorOverlay, type NuxtInspectorPanel } from './inspector.ts'
import './style.css'

const documents = createSamples(samples, example)

const NuxtPlayground = defineComponent({
  name: 'NuxtPlayground',
  setup() {
    const locale = ref<Locale>(syncLocaleFromLocation())
    const theme = ref<Theme>(initTheme())
    const copyText = computed(() => playgroundCopy[locale.value])
    const sample = ref(documents.preset >= 0 ? documents.preset : 0)
    const source = ref(documents.read(sample.value, documents.format))
    const panel = ref<NuxtInspectorPanel | null>(null)
    const byokOpen = ref(false)
    const copiedSource = ref(false)

    const chat = createConversation(
      () => getNuxtUIRuntime(locale.value),
      () => undefined,
      undefined,
      () => ({
        stoppedChat: copyText.value.stoppedChat,
        stoppedReplay: copyText.value.stoppedReplay,
        failed: copyText.value.requestFailed
      })
    )
    chat.format.value = documents.format
    chat.connected.value = documents.live

    watchEffect(() => {
      document.title = copyText.value.nuxtTitle
    })

    function syncUrl() {
      documents.navigate(sample.value, chat.format.value, chat.connected.value)
    }

    function preview(text = source.value, stream = false) {
      source.value = text
      chat.clear()
      void chat.send('', text, !stream)
    }

    function selectSample(nextIndex: number) {
      sample.value = (nextIndex + samples.length) % samples.length
      syncUrl()
      if (!chat.connected.value) preview(documents.read(sample.value, chat.format.value))
    }

    function switchFormat(nextFormat: 'mdx' | 'mdc') {
      if (chat.format.value === nextFormat) return
      chat.format.value = nextFormat
      syncUrl()
      if (!chat.connected.value) preview(documents.read(sample.value, nextFormat))
    }

    function toggleLocale() {
      const next: Locale = locale.value === 'zh' ? 'en' : 'zh'
      history.replaceState(null, '', buildLocaleHref(next))
      setLocale(next)
      locale.value = next
      if (!chat.connected.value) preview(source.value)
    }

    function toggleTheme() {
      const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
      applyTheme(next)
      theme.value = next
    }

    onMounted(() => {
      void localModel().then(model => {
        chat.proxyModel.value = model
      })
      syncUrl()
      if (!chat.connected.value) preview(source.value, documents.stream)
    })

    onBeforeUnmount(() => chat.clear())

    function renderDoc(turn: Turn | undefined) {
      const text = copyText.value
      if (!turn) return h('p', { class: 'nuxt-empty' }, text.emptyPreview)
      return h('div', { class: 'nuxt-preview-body' }, [
        h(IntelligentMarkdown, { session: turn.session }, turn.slots),
        turn.error ? h(UAlert, { color: 'warning', variant: 'soft', title: turn.error }) : null,
        turn.diagnostics.length > 0
          ? h(UAlert, { color: 'info', variant: 'soft', title: turn.diagnostics.join(' | ') })
          : null
      ])
    }

    function renderEditor() {
      const text = copyText.value
      const activeTurn = chat.turns[0]
      return h('div', { class: 'nuxt-panes' }, [
        h(UCard, { class: 'nuxt-pane-card' }, {
          header: () => h('div', { class: 'nuxt-card-head' }, [
            h('strong', `${chat.format.value.toUpperCase()} ${text.sourceHeading}`),
            h('div', { class: 'nuxt-btn-row' }, [
              h(UButton, {
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                onClick: () => {
                  documents.write(sample.value, chat.format.value)
                  preview(documents.read(sample.value, chat.format.value))
                }
              }, () => text.reset),
              h(UButton, {
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                onClick: async () => {
                  try {
                    await navigator.clipboard.writeText(source.value)
                    copiedSource.value = true
                    setTimeout(() => {
                      copiedSource.value = false
                    }, 1500)
                  } catch { /* ignore */ }
                }
              }, () => copiedSource.value ? text.copied : text.copy)
            ])
          ]),
          default: () => h('textarea', {
            class: 'nuxt-editor-textarea',
            'aria-label': text.sourceAria,
            value: source.value,
            rows: 22,
            spellcheck: false,
            onInput: (e: Event) => {
              const next = (e.target as HTMLTextAreaElement).value
              documents.write(sample.value, chat.format.value, next)
              preview(next)
            }
          })
        }),
        h(UCard, { class: 'nuxt-pane-card' }, {
          header: () => h('div', { class: 'nuxt-card-head' }, [
            h('strong', text.previewHeading),
            h(UButton, {
              size: 'xs',
              color: chat.loading.value ? 'error' : 'primary',
              variant: chat.loading.value ? 'outline' : 'solid',
              onClick: () => chat.loading.value ? chat.loading.value.abort() : preview(source.value, true)
            }, () => chat.loading.value ? text.stopReplay : text.replay)
          ]),
          default: () => renderDoc(activeTurn)
        })
      ])
    }

    function renderChat() {
      const text = copyText.value
      if (!chat.model.value) {
        return h(UCard, { class: 'nuxt-byok-card' }, () => h(NuxtByokForm, {
          locale: locale.value,
          initial: chat.byok.value,
          inline: true,
          onSaved: cfg => chat.setCredentials(cfg),
          onCleared: () => chat.removeCredentials()
        }))
      }
      return h('div', { class: 'nuxt-chat' }, [
        chat.turns.length === 0
          ? h(UCard, null, () => h('div', { class: 'nuxt-empty-chat' }, [
            h('p', text.chatEmptyDesc),
            h('div', { class: 'nuxt-btn-row' }, samples.slice(0, 6).map(([label, question, slug]) =>
              h(UButton, {
                key: slug,
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                onClick: () => void chat.send(question)
              }, () => sampleTitle('nuxt-ui', slug, label, locale.value))))
          ]))
          : h('div', { class: 'nuxt-thread' }, chat.turns.map(turn =>
            h(UCard, { key: turn.id }, {
              header: () => h('div', { class: 'nuxt-card-head' }, [
                h('strong', turn.question),
                h('div', { class: 'nuxt-btn-row' }, [
                  turn.prompt ? h(UButton, {
                    size: 'xs',
                    variant: 'ghost',
                    color: 'neutral',
                    onClick: () => { panel.value = { title: text.actualPrompt, messages: turn.prompt } }
                  }, () => text.actualPrompt) : null,
                  h(UButton, {
                    size: 'xs',
                    variant: 'ghost',
                    color: 'neutral',
                    onClick: () => { panel.value = { title: text.rawSource(turn.format.toUpperCase()), content: turn.source } }
                  }, () => text.rawSource(turn.format.toUpperCase()))
                ])
              ]),
              default: () => renderDoc(turn)
            }))),
        h(UCard, null, () => h('div', { class: 'nuxt-composer-row' }, [
          h(UInput<string, Record<string, never>>, {
            class: 'nuxt-composer-input',
            'aria-label': text.messageAria,
            modelValue: chat.draft.value,
            placeholder: text.messagePlaceholder,
            'onUpdate:modelValue': (v: unknown) => { chat.draft.value = String(v ?? '') },
            onKeydown: (e: KeyboardEvent) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void chat.send(chat.draft.value)
              }
            }
          }),
          h(UButton, {
            color: chat.loading.value ? 'error' : 'primary',
            onClick: () => chat.loading.value ? chat.loading.value.abort() : void chat.send(chat.draft.value)
          }, () => chat.loading.value ? text.stopGenerate : text.send)
        ]))
      ])
    }

    return () => {
      const text = copyText.value
      const activeTurn = chat.turns[chat.turns.length - 1]
      const activeTitle = chat.connected.value
        ? activeTurn?.question
        : sampleTitle('nuxt-ui', samples[sample.value][2], samples[sample.value][0], locale.value)

      return h(UApp, { toaster: null }, {
        default: () => h('div', { class: 'nuxt-shell' }, [
          h('header', { class: 'nuxt-header' }, [
            h('div', { class: 'nuxt-header-left' }, [
              h('a', { href: homeHref(), class: 'nuxt-brand' }, [h(BrandLogo, { size: 20 }), h('span', 'intelligent-md')]),
              h('nav', { class: 'nuxt-nav', 'aria-label': text.navAria }, [
                h('a', { href: docsHref(), class: 'nuxt-nav-link' }, text.docs)
              ]),
              h(UBadge, { color: 'primary', variant: 'soft' }, () => 'Nuxt UI + TanStack Charts')
            ]),
            h('div', { class: 'nuxt-btn-row' }, [
              h(UButton, {
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                'aria-label': text.localeLabel,
                onClick: toggleLocale
              }, () => locale.value === 'zh' ? 'EN' : '中文'),
              h(UButton, {
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                'aria-label': theme.value === 'dark' ? text.toLight : text.toDark,
                onClick: toggleTheme
              }, () => theme.value === 'dark' ? '☀' : '☾'),
              h('div', { class: 'nuxt-seg', role: 'group', 'aria-label': text.modeLabel }, [
                h(UButton, {
                  size: 'xs',
                  variant: !chat.connected.value ? 'solid' : 'ghost',
                  color: !chat.connected.value ? 'primary' : 'neutral',
                  onClick: () => {
                    chat.connected.value = false
                    syncUrl()
                    preview(documents.read(sample.value, chat.format.value))
                  }
                }, () => text.modeEditor),
                h(UButton, {
                  size: 'xs',
                  variant: chat.connected.value ? 'solid' : 'ghost',
                  color: chat.connected.value ? 'primary' : 'neutral',
                  onClick: () => {
                    chat.clear()
                    chat.connected.value = true
                    syncUrl()
                  }
                }, () => chat.sourceMode.value === 'proxy' ? text.modeChatProxy : text.modeChatLive)
              ])
            ])
          ]),

          h('div', { class: 'nuxt-toolbar' }, [
            !chat.connected.value
              ? h('div', { class: 'nuxt-btn-row' }, [
                h('select', {
                  class: 'nuxt-native-select',
                  'aria-label': text.samplePickerAria,
                  value: String(sample.value),
                  onChange: (e: Event) => selectSample(Number((e.target as HTMLSelectElement).value))
                }, samples.map(([label, , slug], idx) =>
                  h('option', { key: slug, value: String(idx) }, sampleTitle('nuxt-ui', slug, label, locale.value)))),
                h(UButton, {
                  size: 'xs',
                  variant: 'outline',
                  color: 'neutral',
                  'aria-label': text.prevSample,
                  onClick: () => selectSample(sample.value - 1)
                }, () => '‹'),
                h(UButton, {
                  size: 'xs',
                  variant: 'outline',
                  color: 'neutral',
                  'aria-label': text.nextSample,
                  onClick: () => selectSample(sample.value + 1)
                }, () => '›'),
                h('span', { class: 'nuxt-counter' }, `${sample.value + 1} / ${samples.length}`)
              ])
              : h('div', { class: 'nuxt-btn-row' }, [
                h(UButton, { size: 'xs', variant: 'outline', color: 'neutral', onClick: () => chat.clear() }, () => text.newChat),
                chat.sourceMode.value !== 'proxy'
                  ? h(UButton, { size: 'xs', variant: 'outline', color: 'neutral', onClick: () => { byokOpen.value = true } },
                    () => chat.model.value ? text.credentials : text.setCredentials)
                  : null,
                chat.model.value ? h(UBadge, { color: 'neutral', variant: 'soft' },
                  () => (chat.sourceMode.value === 'byok' ? 'BYOK · ' : '') + chat.model.value) : null
              ]),

            h('div', { class: 'nuxt-btn-row' }, [
              h(UButton, {
                size: 'xs',
                variant: 'soft',
                color: 'primary',
                disabled: !activeTurn,
                onClick: () => {
                  if (!activeTurn) return
                  panel.value = {
                    title: text.exportTitle,
                    blogExport: { session: activeTurn.session, format: chat.format.value, title: activeTitle }
                  }
                }
              }, () => text.exportBlog),
              h(UButton, {
                size: 'xs',
                variant: 'outline',
                color: 'neutral',
                onClick: () => {
                  panel.value = {
                    title: text.contractTitle(chat.format.value.toUpperCase()),
                    content: JSON.stringify(JSON.parse(getNuxtUIRuntime(locale.value).generatePrompt({ format: chat.format.value })), null, 2)
                  }
                }
              }, () => text.contract),
              h('div', { class: 'nuxt-seg', role: 'group', 'aria-label': text.formatLabel }, [
                h(UButton, {
                  size: 'xs',
                  variant: chat.format.value === 'mdx' ? 'solid' : 'ghost',
                  color: chat.format.value === 'mdx' ? 'primary' : 'neutral',
                  onClick: () => switchFormat('mdx')
                }, () => 'MDX'),
                h(UButton, {
                  size: 'xs',
                  variant: chat.format.value === 'mdc' ? 'solid' : 'ghost',
                  color: chat.format.value === 'mdc' ? 'primary' : 'neutral',
                  onClick: () => switchFormat('mdc')
                }, () => 'MDC')
              ])
            ])
          ]),

          chat.connected.value ? renderChat() : renderEditor(),

          h(NuxtInspectorOverlay, {
            panel: panel.value,
            locale: locale.value,
            onClose: () => { panel.value = null }
          }),
          byokOpen.value ? h('div', {
            class: 'nuxt-overlay-backdrop',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': text.byokDialogTitle,
            onClick: (e: MouseEvent) => { if (e.target === e.currentTarget) byokOpen.value = false }
          }, [
            h('div', { class: 'nuxt-modal' }, [
              h('div', { class: 'nuxt-drawer-head' }, [
                h('strong', text.byokDialogTitle),
                h(UButton, { size: 'xs', variant: 'ghost', color: 'neutral', onClick: () => { byokOpen.value = false } }, () => text.close)
              ]),
              h('div', { class: 'nuxt-drawer-body' }, [
                h(NuxtByokForm, {
                  locale: locale.value,
                  initial: chat.byok.value,
                  onSaved: cfg => {
                    chat.setCredentials(cfg)
                    byokOpen.value = false
                  },
                  onCleared: () => {
                    chat.removeCredentials()
                    byokOpen.value = false
                  }
                })
              ])
            ])
          ]) : null
        ])
      })
    }
  }
})

document.body.className = 'nuxt-ui-page'
const app = createApp(NuxtPlayground)
app.use(ui)
app.mount(document.querySelector('main')!)
window.addEventListener('pagehide', event => {
  if (!event.persisted) app.unmount()
})
