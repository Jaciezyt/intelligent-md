import { computed, createApp, defineComponent, h, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import type { OpenOptions, Session } from '@intelligent-md/runtime'
import { buildLocaleHref, setLocale, syncLocaleFromLocation, type Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo-vue.ts'
import { createSamples, docsHref, homeHref } from '../shared/playground.ts'
import { playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { streamReply } from '../shared/stream.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { VueBlogExportPanel } from '../shared/vue-export-panel.ts'
import { example, samples } from './examples.ts'
import type { ChartEngineAdapter } from './mount-element.ts'
import './style.css'

type EngineId = 'element' | 'antd' | 'nuxt-ui'
type Format = OpenOptions['format']

const engines: ReadonlyArray<{ id: EngineId; label: string; badge: string }> = [
  { id: 'element', label: 'Element Plus · ECharts', badge: 'Vue 3 · SVG' },
  { id: 'antd', label: 'Ant Design Charts', badge: 'React 19 · AntV G2' },
  { id: 'nuxt-ui', label: 'Nuxt UI · TanStack Charts', badge: 'Vue 3 · UChart' }
]

const adapterCache = new Map<EngineId, Promise<ChartEngineAdapter>>()

function loadEngine(id: EngineId): Promise<ChartEngineAdapter> {
  let pending = adapterCache.get(id)
  if (!pending) {
    if (id === 'antd') pending = import('./mount-antd.tsx').then(m => m.antdChartsAdapter)
    else if (id === 'nuxt-ui') pending = import('./mount-nuxt.ts').then(m => m.nuxtChartsAdapter)
    else pending = import('./mount-element.ts').then(m => m.elementChartsAdapter)
    adapterCache.set(id, pending)
  }
  return pending
}

function readInitialEngine(): EngineId {
  const raw = new URLSearchParams(location.search).get('engine')
  if (raw === 'antd' || raw === 'nuxt-ui' || raw === 'element') return raw
  return 'element'
}

const documents = createSamples(samples, example)

const ChartsPlayground = defineComponent({
  name: 'ChartsPlayground',
  setup() {
    const locale = ref<Locale>(syncLocaleFromLocation())
    const theme = ref<Theme>(initTheme())
    const engine = ref<EngineId>(readInitialEngine())
    const format = ref<Format>(documents.format)
    const sample = ref(documents.preset >= 0 ? documents.preset : 0)
    const source = ref(documents.read(sample.value, format.value))
    const streaming = ref(false)
    const loadingEngine = ref(false)
    const diagnostics = ref<string[]>([])
    const errorMessage = ref('')
    const copiedSource = ref(false)
    const drawerMode = ref<'export' | 'contract' | null>(null)
    const contractJson = ref('')
    const previewHost = ref<HTMLElement | null>(null)
    const copyText = computed(() => playgroundCopy[locale.value])

    let activeSession: Session | null = null
    let activeUnmount: (() => void) | null = null
    let activeAbort: AbortController | null = null
    let serial = 0
    let renderToken = 0

    watchEffect(() => {
      document.title = copyText.value.chartsTitle
    })

    function syncUrl() {
      const url = new URL(location.href)
      url.searchParams.set('charts', '')
      url.searchParams.set('engine', engine.value)
      url.searchParams.set('example', samples[sample.value][2])
      if (format.value === 'mdc') url.searchParams.set('mdc', '')
      else url.searchParams.delete('mdc')
      history.replaceState(null, '', url)
    }

    function cleanupSession() {
      activeAbort?.abort()
      activeAbort = null
      streaming.value = false
      activeUnmount?.()
      activeUnmount = null
      activeSession?.dispose()
      activeSession = null
    }

    async function renderPreview(nextSource = source.value, replay = false) {
      const token = ++renderToken
      cleanupSession()
      errorMessage.value = ''
      diagnostics.value = []
      loadingEngine.value = true

      const adapter = await loadEngine(engine.value)
      if (token !== renderToken || !previewHost.value) return
      loadingEngine.value = false

      const rt = adapter.runtime(locale.value)
      const session = rt.open({ documentId: `charts-${engine.value}-${++serial}`, format: format.value })
      activeSession = session
      session.subscribe(frame => {
        diagnostics.value = frame.diagnostics.map(d => `${d.code} · ${d.message}`)
      })
      activeUnmount = adapter.mount(previewHost.value, session, theme.value)

      if (!replay) {
        session.append(nextSource)
        session.finish()
        return
      }

      const controller = new AbortController()
      activeAbort = controller
      streaming.value = true
      try {
        await streamReply(nextSource, controller.signal, delta => {
          if (session.getSnapshot().phase !== 'open') return
          session.append(delta)
          session.flush()
        }, () => {})
      } catch (err) {
        if (!controller.signal.aborted) errorMessage.value = err instanceof Error ? err.message : copyText.value.requestFailed
      } finally {
        if (controller.signal.aborted) errorMessage.value = copyText.value.stoppedReplay
        session.finish()
        if (activeAbort === controller) {
          activeAbort = null
          streaming.value = false
        }
      }
    }

    function switchEngine(next: EngineId) {
      if (engine.value === next) return
      engine.value = next
      syncUrl()
      void renderPreview(source.value, false)
    }

    function selectSample(nextIndex: number) {
      sample.value = (nextIndex + samples.length) % samples.length
      source.value = documents.read(sample.value, format.value)
      syncUrl()
      void renderPreview(source.value, false)
    }

    function switchFormat(nextFormat: Format) {
      if (format.value === nextFormat) return
      format.value = nextFormat
      source.value = documents.read(sample.value, nextFormat)
      syncUrl()
      void renderPreview(source.value, false)
    }

    function toggleLocale() {
      const next: Locale = locale.value === 'zh' ? 'en' : 'zh'
      history.replaceState(null, '', buildLocaleHref(next))
      setLocale(next)
      locale.value = next
      void renderPreview(source.value, false)
    }

    function toggleTheme() {
      const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
      applyTheme(next)
      theme.value = next
      void renderPreview(source.value, false)
    }

    async function openContract() {
      const adapter = await loadEngine(engine.value)
      contractJson.value = JSON.stringify(JSON.parse(adapter.runtime(locale.value).generatePrompt({ format: format.value })), null, 2)
      drawerMode.value = 'contract'
    }

    onMounted(() => {
      syncUrl()
      void renderPreview(source.value, documents.stream)
    })

    onBeforeUnmount(() => cleanupSession())

    return () => {
      const text = copyText.value
      const activeTitle = sampleTitle('charts', samples[sample.value][2], samples[sample.value][0], locale.value)
      const activeEngineInfo = engines.find(item => item.id === engine.value) ?? engines[0]

      return h('div', { class: 'charts-shell' }, [
        h('header', { class: 'charts-header' }, [
          h('div', { class: 'charts-row' }, [
            h('a', { href: homeHref(), class: 'charts-brand' }, [h(BrandLogo, { size: 20 }), h('span', 'intelligent-md')]),
            h('nav', { class: 'charts-nav', 'aria-label': text.navAria }, [
              h('a', { href: docsHref(), class: 'charts-nav-link' }, text.docs)
            ]),
            h('span', { class: 'charts-pill' }, 'Charts Extension')
          ]),
          h('div', { class: 'charts-row' }, [
            h('button', { type: 'button', class: 'charts-btn', 'aria-label': text.localeLabel, onClick: toggleLocale },
              locale.value === 'zh' ? 'EN' : '中文'),
            h('button', { type: 'button', class: 'charts-btn', 'aria-label': theme.value === 'dark' ? text.toLight : text.toDark, onClick: toggleTheme },
              theme.value === 'dark' ? '☀' : '☾')
          ])
        ]),

        h('div', { class: 'charts-engine-bar', role: 'tablist', 'aria-label': text.chartsEngineLabel },
          engines.map(item => h('button', {
            key: item.id,
            type: 'button',
            role: 'tab',
            'aria-selected': engine.value === item.id,
            class: ['charts-engine-tab', engine.value === item.id ? 'is-active' : ''],
            onClick: () => switchEngine(item.id)
          }, [
            h('span', { class: 'charts-engine-name' }, item.label),
            h('span', { class: 'charts-engine-meta' }, item.badge)
          ]))),

        h('div', { class: 'charts-toolbar' }, [
          h('div', { class: 'charts-row' }, [
            h('select', {
              class: 'charts-select',
              'aria-label': text.samplePickerAria,
              value: String(sample.value),
              onChange: (e: Event) => selectSample(Number((e.target as HTMLSelectElement).value))
            }, samples.map(([label, , slug], idx) =>
              h('option', { key: slug, value: String(idx) }, sampleTitle('charts', slug, label, locale.value)))),
            h('button', { type: 'button', class: 'charts-btn', 'aria-label': text.prevSample, onClick: () => selectSample(sample.value - 1) }, '‹'),
            h('button', { type: 'button', class: 'charts-btn', 'aria-label': text.nextSample, onClick: () => selectSample(sample.value + 1) }, '›'),
            h('span', { class: 'charts-counter' }, `${sample.value + 1} / ${samples.length}`)
          ]),
          h('div', { class: 'charts-row' }, [
            h('button', {
              type: 'button',
              class: 'charts-btn charts-btn-primary',
              onClick: () => { if (activeSession) drawerMode.value = 'export' }
            }, text.exportBlog),
            h('button', { type: 'button', class: 'charts-btn', onClick: () => void openContract() }, text.contract),
            h('div', { class: 'charts-seg', role: 'group', 'aria-label': text.formatLabel }, [
              h('button', {
                type: 'button',
                class: ['charts-seg-btn', format.value === 'mdx' ? 'is-active' : ''],
                onClick: () => switchFormat('mdx')
              }, 'MDX'),
              h('button', {
                type: 'button',
                class: ['charts-seg-btn', format.value === 'mdc' ? 'is-active' : ''],
                onClick: () => switchFormat('mdc')
              }, 'MDC')
            ])
          ])
        ]),

        h('div', { class: 'charts-panes' }, [
          h('section', { class: 'charts-card' }, [
            h('div', { class: 'charts-card-head' }, [
              h('strong', `${format.value.toUpperCase()} ${text.sourceHeading}`),
              h('div', { class: 'charts-row' }, [
                h('button', {
                  type: 'button',
                  class: 'charts-btn',
                  onClick: () => {
                    documents.write(sample.value, format.value)
                    source.value = documents.read(sample.value, format.value)
                    void renderPreview(source.value, false)
                  }
                }, text.reset),
                h('button', {
                  type: 'button',
                  class: 'charts-btn',
                  onClick: async () => {
                    try {
                      await navigator.clipboard.writeText(source.value)
                      copiedSource.value = true
                      setTimeout(() => {
                        copiedSource.value = false
                      }, 1500)
                    } catch { /* ignore */ }
                  }
                }, copiedSource.value ? text.copied : text.copy)
              ])
            ]),
            h('textarea', {
              class: 'charts-textarea',
              'aria-label': text.sourceAria,
              value: source.value,
              rows: 22,
              spellcheck: false,
              onInput: (e: Event) => {
                const next = (e.target as HTMLTextAreaElement).value
                source.value = next
                documents.write(sample.value, format.value, next)
                void renderPreview(next, false)
              }
            })
          ]),

          h('section', { class: 'charts-card' }, [
            h('div', { class: 'charts-card-head' }, [
              h('div', { class: 'charts-row' }, [
                h('strong', text.previewHeading),
                h('span', { class: 'charts-pill' }, activeEngineInfo.label)
              ]),
              h('button', {
                type: 'button',
                class: ['charts-btn', streaming.value ? 'charts-btn-danger' : 'charts-btn-primary'],
                onClick: () => streaming.value ? activeAbort?.abort() : void renderPreview(source.value, true)
              }, streaming.value ? text.stopReplay : text.replay)
            ]),
            h('div', { class: 'charts-preview-wrap' }, [
              loadingEngine.value ? h('p', { class: 'charts-status' }, text.connecting) : null,
              h('div', { ref: previewHost, class: 'charts-preview-host', 'data-engine': engine.value }),
              errorMessage.value ? h('div', { class: 'charts-notice is-warn', role: 'alert' }, errorMessage.value) : null,
              diagnostics.value.length > 0 ? h('div', { class: 'charts-notice', role: 'status' }, diagnostics.value.join(' | ')) : null
            ])
          ])
        ]),

        drawerMode.value ? h('div', {
          class: 'charts-backdrop',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': drawerMode.value === 'export' ? text.exportTitle : text.contractTitle(format.value.toUpperCase()),
          onClick: (e: MouseEvent) => { if (e.target === e.currentTarget) drawerMode.value = null }
        }, [
          h('div', { class: 'charts-drawer' }, [
            h('div', { class: 'charts-drawer-head' }, [
              h('strong', drawerMode.value === 'export' ? text.exportTitle : text.contractTitle(format.value.toUpperCase())),
              h('button', { type: 'button', class: 'charts-btn', onClick: () => { drawerMode.value = null } }, text.close)
            ]),
            h('div', { class: 'charts-drawer-body' }, [
              drawerMode.value === 'export' && activeSession
                ? h(VueBlogExportPanel, {
                  target: { session: activeSession, format: format.value, title: activeTitle },
                  locale: locale.value,
                  codeClass: 'charts-code'
                })
                : h('pre', { class: 'charts-code' }, contractJson.value)
            ])
          ])
        ]) : null
      ])
    }
  }
})

document.body.className = 'charts-page'
const app = createApp(ChartsPlayground)
app.mount(document.querySelector('main')!)
window.addEventListener('pagehide', event => {
  if (!event.persisted) app.unmount()
})
