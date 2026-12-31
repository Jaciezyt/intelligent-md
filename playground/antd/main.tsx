import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Alert, Button, Card, ConfigProvider, Empty, Input, Segmented, Select, Space, Tag, theme as antdTheme } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { IntelligentMarkdown } from '@intelligent-md/react'
import type { OpenOptions, Session } from '@intelligent-md/runtime'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-ant-design/style.css'
import { loadByok, type ByokConfig } from '../shared/byok.ts'
import { buildLocaleHref, setLocale, syncLocaleFromLocation, type Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo.tsx'
import { createSamples, docsHref, homeHref } from '../shared/playground.ts'
import { playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { localModel, streamReply, type PromptMessage } from '../shared/stream.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { getAntdRuntime } from './catalog.ts'
import { example, samples } from './examples.ts'
import { AntdByokForm, AntdByokModal, AntdInspector, type AntdInspectorPanel } from './inspector.tsx'
import './style.css'

type Format = OpenOptions['format']
type ChatTurn = {
  id: number
  question: string
  source: string
  session: Session
  format: Format
  completed: boolean
  error: string
  diagnostics: string[]
  prompt?: PromptMessage[]
}

const documents = createSamples(samples, example)

function AntdPlayground() {
  const [locale, setLocaleState] = useState<Locale>(() => syncLocaleFromLocation())
  const [theme, setTheme] = useState<Theme>(() => initTheme())
  const [format, setFormat] = useState<Format>(documents.format)
  const [sample, setSample] = useState(documents.preset >= 0 ? documents.preset : 0)
  const [live, setLive] = useState(documents.live)
  const [source, setSource] = useState(() => documents.read(documents.preset >= 0 ? documents.preset : 0, documents.format))
  const [editorSession, setEditorSession] = useState<Session | null>(null)
  const [diagnostics, setDiagnostics] = useState<string[]>([])
  const [editorError, setEditorError] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [copiedSource, setCopiedSource] = useState(false)
  const [panel, setPanel] = useState<AntdInspectorPanel | null>(null)
  const [byokOpen, setByokOpen] = useState(false)
  const [proxyModel, setProxyModel] = useState<string | null>(null)
  const [byok, setByok] = useState<ByokConfig | null>(() => loadByok())
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')

  const abortRef = useRef<AbortController | null>(null)
  const editorSessionRef = useRef<Session | null>(null)
  const turnsRef = useRef<ChatTurn[]>([])
  const serialRef = useRef(0)

  const text = playgroundCopy[locale]
  const activeModel = proxyModel || byok?.model || null
  const sourceMode = proxyModel ? 'proxy' : byok ? 'byok' : 'none'

  useEffect(() => {
    document.title = text.antdTitle
  }, [text.antdTitle])

  useEffect(() => {
    void localModel().then(setProxyModel)
  }, [])

  const openEditorSession = useCallback(async (nextSource: string, nextFormat: Format, nextLocale: Locale, replay: boolean) => {
    abortRef.current?.abort()
    abortRef.current = null
    editorSessionRef.current?.dispose()
    setEditorError('')
    setDiagnostics([])

    const runtime = getAntdRuntime(nextLocale)
    const session = runtime.open({ documentId: 'antd-editor-' + ++serialRef.current, format: nextFormat })
    editorSessionRef.current = session
    setEditorSession(session)
    session.subscribe(frame => {
      setDiagnostics(frame.diagnostics.map(d => `${d.code} · ${d.message}`))
    })

    if (!replay) {
      session.append(nextSource)
      session.finish()
      setStreaming(false)
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setStreaming(true)
    try {
      await streamReply(nextSource, controller.signal, delta => {
        if (session.getSnapshot().phase !== 'open') return
        session.append(delta)
        session.flush()
      }, () => {})
    } catch (error) {
      if (!controller.signal.aborted) setEditorError(error instanceof Error ? error.message : text.requestFailed)
    } finally {
      if (controller.signal.aborted) setEditorError(text.stoppedReplay)
      session.finish()
      if (abortRef.current === controller) {
        abortRef.current = null
        setStreaming(false)
      }
    }
  }, [text.requestFailed, text.stoppedReplay])

  useEffect(() => {
    documents.navigate(sample, format, live)
    if (!live) void openEditorSession(source, format, locale, documents.stream && serialRef.current === 0)
  }, [sample, format, live, locale, openEditorSession])

  useEffect(() => () => {
    abortRef.current?.abort()
    editorSessionRef.current?.dispose()
    for (const turn of turnsRef.current) turn.session.dispose()
  }, [])

  function selectSample(nextIndex: number, nextFormat = format) {
    const wrapped = (nextIndex + samples.length) % samples.length
    const nextSource = documents.read(wrapped, nextFormat)
    setSample(wrapped)
    setFormat(nextFormat)
    setSource(nextSource)
    if (!live) void openEditorSession(nextSource, nextFormat, locale, false)
  }

  function switchFormat(nextFormat: Format) {
    if (nextFormat === format) return
    const nextSource = documents.read(sample, nextFormat)
    setFormat(nextFormat)
    setSource(nextSource)
    if (!live) void openEditorSession(nextSource, nextFormat, locale, false)
  }

  function toggleLocale() {
    const next: Locale = locale === 'zh' ? 'en' : 'zh'
    history.replaceState(null, '', buildLocaleHref(next))
    setLocale(next)
    setLocaleState(next)
  }

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
  }

  function clearChat() {
    abortRef.current?.abort()
    abortRef.current = null
    setStreaming(false)
    for (const turn of turnsRef.current) turn.session.dispose()
    turnsRef.current = []
    setTurns([])
  }

  async function sendChat(question: string) {
    const trimmed = question.trim()
    if (!trimmed || streaming || !activeModel) return
    const runtime = getAntdRuntime(locale)
    const id = ++serialRef.current
    const options = { documentId: 'antd-chat-' + id, format }
    const session = runtime.open({ ...options, recoverDisplayProps: true })
    const turn: ChatTurn = { id, question: trimmed, source: '', session, format, completed: false, error: '', diagnostics: [] }
    session.subscribe(frame => {
      turn.diagnostics = frame.diagnostics.map(d => `${d.code} · ${d.message}`)
      setTurns([...turnsRef.current])
    })
    const prevTurns = [...turnsRef.current]
    turnsRef.current = [...prevTurns, turn]
    setTurns(turnsRef.current)
    setDraft('')

    const controller = new AbortController()
    abortRef.current = controller
    setStreaming(true)
    try {
      await streamReply({
        contract: runtime.generatePrompt(options),
        turns: prevTurns,
        question: trimmed,
        byok: proxyModel ? null : byok
      }, controller.signal, delta => {
        if (session.getSnapshot().phase !== 'open') return
        turn.source += delta
        session.append(delta)
        session.flush()
      }, messages => {
        turn.prompt = messages
      })
      turn.completed = !controller.signal.aborted
    } catch (error) {
      turn.error = error instanceof Error ? error.message : text.requestFailed
    } finally {
      if (controller.signal.aborted) turn.error = text.stoppedChat
      session.finish()
      setTurns([...turnsRef.current])
      if (abortRef.current === controller) {
        abortRef.current = null
        setStreaming(false)
      }
    }
  }

  const activeExportSession = live ? turns[turns.length - 1]?.session : editorSession
  const activeExportTitle = live ? turns[turns.length - 1]?.question : sampleTitle('antd', samples[sample][2], samples[sample][0], locale)

  return <ConfigProvider
    locale={locale === 'zh' ? zhCN : enUS}
    theme={{ algorithm: theme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm }}
  >
    <div className="antd-shell">
      <header className="antd-header">
        <div className="antd-header-left">
          <a href={homeHref()} className="antd-brand">
            <BrandLogo size={20} />
            <span>intelligent-md</span>
          </a>
          <nav className="antd-nav" aria-label={text.navAria}>
            <a href={docsHref()} className="antd-nav-link">{text.docs}</a>
          </nav>
          <Tag color="blue">Ant Design + Charts</Tag>
        </div>

        <Space size="small" wrap>
          <Button size="small" aria-label={text.localeLabel} onClick={toggleLocale}>
            {locale === 'zh' ? 'EN' : '中文'}
          </Button>
          <Button size="small" aria-label={theme === 'dark' ? text.toLight : text.toDark} onClick={toggleTheme}>
            {theme === 'dark' ? '☀' : '☾'}
          </Button>
          <Segmented
            size="small"
            aria-label={text.modeLabel}
            value={live ? 'chat' : 'editor'}
            options={[
              { label: text.modeEditor, value: 'editor' },
              { label: sourceMode === 'proxy' ? text.modeChatProxy : text.modeChatLive, value: 'chat' }
            ]}
            onChange={v => {
              abortRef.current?.abort()
              setLive(v === 'chat')
            }}
          />
        </Space>
      </header>

      <div className="antd-toolbar">
        {!live ? (
          <Space size="small" wrap>
            <Select
              aria-label={text.samplePickerAria}
              value={sample}
              style={{ minWidth: 210 }}
              options={samples.map(([label, , slug], idx) => ({
                value: idx,
                label: sampleTitle('antd', slug, label, locale)
              }))}
              onChange={idx => selectSample(idx)}
            />
            <Button size="small" aria-label={text.prevSample} onClick={() => selectSample(sample - 1)}>‹</Button>
            <Button size="small" aria-label={text.nextSample} onClick={() => selectSample(sample + 1)}>›</Button>
            <span className="antd-counter">{sample + 1} / {samples.length}</span>
          </Space>
        ) : (
          <Space size="small" wrap>
            <Button size="small" onClick={clearChat}>{text.newChat}</Button>
            {sourceMode !== 'proxy' && (
              <Button size="small" onClick={() => setByokOpen(true)}>
                {activeModel ? text.credentials : text.setCredentials}
              </Button>
            )}
            {activeModel && <Tag>{(sourceMode === 'byok' ? 'BYOK · ' : '') + activeModel}</Tag>}
          </Space>
        )}

        <Space size="small" wrap>
          <Button
            size="small"
            type="primary"
            ghost
            disabled={!activeExportSession}
            onClick={() => activeExportSession && setPanel({
              title: text.exportTitle,
              blogExport: { session: activeExportSession, format, title: activeExportTitle }
            })}
          >
            {text.exportBlog}
          </Button>
          <Button
            size="small"
            onClick={() => setPanel({
              title: text.contractTitle(format.toUpperCase()),
              content: JSON.stringify(JSON.parse(getAntdRuntime(locale).generatePrompt({ format })), null, 2)
            })}
          >
            {text.contract}
          </Button>
          <Segmented
            size="small"
            aria-label={text.formatLabel}
            value={format}
            options={[{ label: 'MDX', value: 'mdx' }, { label: 'MDC', value: 'mdc' }]}
            onChange={v => switchFormat(v as Format)}
          />
        </Space>
      </div>

      {!live ? (
        <div className="antd-panes">
          <Card
            size="small"
            className="antd-pane-card"
            title={`${format.toUpperCase()} ${text.sourceHeading}`}
            extra={<Space size="small">
              <Button size="small" onClick={() => {
                documents.write(sample, format)
                const next = documents.read(sample, format)
                setSource(next)
                void openEditorSession(next, format, locale, false)
              }}>{text.reset}</Button>
              <Button size="small" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(source)
                  setCopiedSource(true)
                  setTimeout(() => setCopiedSource(false), 1500)
                } catch { /* ignore */ }
              }}>{copiedSource ? text.copied : text.copy}</Button>
            </Space>}
          >
            <Input.TextArea
              aria-label={text.sourceAria}
              className="antd-editor-textarea"
              value={source}
              autoSize={{ minRows: 22 }}
              spellCheck={false}
              onChange={e => {
                const next = e.target.value
                setSource(next)
                documents.write(sample, format, next)
                void openEditorSession(next, format, locale, false)
              }}
            />
          </Card>

          <Card
            size="small"
            className="antd-pane-card"
            title={text.previewHeading}
            extra={<Button
              size="small"
              type={streaming ? 'default' : 'primary'}
              danger={streaming}
              onClick={() => streaming ? abortRef.current?.abort() : void openEditorSession(source, format, locale, true)}
            >
              {streaming ? text.stopReplay : text.replay}
            </Button>}
          >
            {editorSession
              ? <div className="antd-preview-body">
                <IntelligentMarkdown session={editorSession} />
                {editorError && <Alert type="warning" title={editorError} showIcon />}
                {diagnostics.length > 0 && <Alert type="info" title={diagnostics.join(' | ')} showIcon />}
              </div>
              : <Empty description={text.emptyPreview} />}
          </Card>
        </div>
      ) : (
        <div className="antd-chat">
          {!activeModel ? (
            <Card className="antd-byok-card">
              <AntdByokForm
                locale={locale}
                initial={byok}
                inline
                onSaved={setByok}
                onCleared={() => setByok(null)}
              />
            </Card>
          ) : (
            <>
              <div className="antd-thread">
                {turns.length === 0 && <Card className="antd-empty-chat">
                  <Empty description={text.chatEmptyDesc} />
                  <Space wrap style={{ justifyContent: 'center', marginTop: 12 }}>
                    {samples.slice(0, 6).map(([label, question, slug]) => (
                      <Button key={slug} size="small" onClick={() => void sendChat(question)}>
                        {sampleTitle('antd', slug, label, locale)}
                      </Button>
                    ))}
                  </Space>
                </Card>}
                {turns.map(turn => (
                  <Card
                    key={turn.id}
                    size="small"
                    title={turn.question}
                    extra={<Space size="small">
                      {turn.prompt && <Button size="small" onClick={() => setPanel({ title: text.actualPrompt, messages: turn.prompt })}>
                        {text.actualPrompt}
                      </Button>}
                      <Button size="small" onClick={() => setPanel({ title: text.rawSource(turn.format.toUpperCase()), content: turn.source })}>
                        {text.rawSource(turn.format.toUpperCase())}
                      </Button>
                    </Space>}
                  >
                    <IntelligentMarkdown session={turn.session} />
                    {turn.error && <Alert type="warning" title={turn.error} showIcon style={{ marginTop: 12 }} />}
                    {turn.diagnostics.length > 0 && <Alert type="info" title={turn.diagnostics.join(' | ')} showIcon style={{ marginTop: 12 }} />}
                  </Card>
                ))}
              </div>
              <Card size="small" className="antd-composer-card">
                <Space.Compact style={{ width: '100%' }}>
                  <Input
                    aria-label={text.messageAria}
                    value={draft}
                    placeholder={text.messagePlaceholder}
                    onChange={e => setDraft(e.target.value)}
                    onPressEnter={() => void sendChat(draft)}
                  />
                  <Button
                    type="primary"
                    danger={streaming}
                    onClick={() => streaming ? abortRef.current?.abort() : void sendChat(draft)}
                  >
                    {streaming ? text.stopGenerate : text.send}
                  </Button>
                </Space.Compact>
              </Card>
            </>
          )}
        </div>
      )}

      <AntdInspector panel={panel} locale={locale} onClose={() => setPanel(null)} />
      <AntdByokModal
        open={byokOpen}
        locale={locale}
        initial={byok}
        onClose={() => setByokOpen(false)}
        onSaved={setByok}
        onCleared={() => setByok(null)}
      />
    </div>
  </ConfigProvider>
}

document.body.className = 'antd-page'
const root = createRoot(document.querySelector('main')!)
root.render(<StrictMode><AntdPlayground /></StrictMode>)
window.addEventListener('pagehide', event => {
  if (!event.persisted) root.unmount()
})
