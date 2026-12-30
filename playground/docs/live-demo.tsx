import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Alert, Badge, Button, Card, CardTitle, Textarea } from '@astrafoundry/design/ui'
import { Code } from '@astrafoundry/icons/code'
import { Pause } from '@astrafoundry/icons/pause'
import { Play } from '@astrafoundry/icons/play'
import { RotateCcw } from '@astrafoundry/icons/rotate-ccw'
import { Sparkles } from '@astrafoundry/icons/sparkles'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import { IntelligentMarkdown, useInstanceContext } from '@intelligent-md/react'
import { createIntelligentMD, type Registration, type Runtime, type Session } from '@intelligent-md/runtime'
import type { Locale } from '../shared/i18n.ts'
import { simulateStream } from '../shared/stream.ts'
import { CopyButton } from './copy-button.tsx'

type ActionEntry = { id: number; label: string; tone: 'info' | 'success' | 'danger' }

function ActionBoard({ title = 'Action Log', initial }: { title?: string; initial?: string }) {
  const ctx = useInstanceContext()
  const [entries, setEntries] = useState<ActionEntry[]>(() => (
    initial ? [{ id: 1, label: initial, tone: 'info' }] : []
  ))
  const seq = useRef(initial ? 1 : 0)

  useEffect(() => {
    const offPing = ctx.handle('ping', input => {
      const payload = (input ?? {}) as { label?: string; tone?: 'info' | 'success' | 'danger' }
      const label = typeof payload.label === 'string' ? payload.label : 'Triggered'
      const tone = payload.tone === 'success' || payload.tone === 'danger' ? payload.tone : 'info'
      setEntries(prev => [...prev.slice(-4), { id: ++seq.current, label, tone }])
    })
    const offReset = ctx.handle('reset', () => {
      setEntries([])
    })
    return () => {
      offPing()
      offReset()
    }
  }, [ctx])

  return <Card className="imd-astra-card">
    <div className="flex items-center justify-between gap-2">
      <CardTitle>{title}</CardTitle>
      <Badge variant="outline">{entries.length}</Badge>
    </div>
    {entries.length === 0 ? (
      <p className="text-xs text-muted-foreground">—</p>
    ) : (
      <div className="flex flex-wrap gap-1.5">
        {entries.map(item => (
          <Badge key={item.id} tone={item.tone}>{item.label}</Badge>
        ))}
      </div>
    )}
  </Card>
}

function DocsActionOrBindButton({
  target,
  variant = 'secondary',
  onPress,
  onValueChange,
  disabled,
  children
}: {
  target?: number
  variant?: 'primary' | 'secondary' | 'ghost'
  onPress?: (payload: Record<string, never>) => void
  onValueChange?: (value: number) => void
  disabled?: boolean
  children?: ReactNode
}) {
  return <Button
    variant={variant}
    size="sm"
    disabled={disabled}
    onClick={() => {
      if (target !== undefined) onValueChange?.(target)
      onPress?.({})
    }}
  >
    {children}
  </Button>
}

const docsButtonRegistration: Registration = {
  component: DocsActionOrBindButton,
  contract: {
    content: 'inline',
    props: {
      value: { type: 'number', default: 0 },
      target: { type: 'number' },
      variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' }
    },
    model: { prop: 'value', event: 'change' },
    events: {
      press: { type: 'object', fields: {} },
      change: { type: 'number' }
    }
  },
  events: { press: 'onPress', change: 'onValueChange' }
}

const actionBoardRegistration: Registration = {
  component: ActionBoard,
  contract: {
    content: 'none',
    props: {
      title: { type: 'string', default: 'Action Log' },
      initial: { type: 'string' }
    }
  },
  actions: {
    ping: {
      type: 'object',
      fields: {
        label: { type: 'string', required: true },
        tone: { type: 'enum', values: ['info', 'success', 'danger'] }
      }
    },
    reset: { type: 'object', fields: {} }
  }
}

const zhLabels = {
  value: '数值',
  progress: '进度',
  meter: '用量',
  increment: '增加',
  decrement: '减少',
  parameter: (name: string) => '系数 ' + name,
  parameterInput: (name: string) => '输入系数 ' + name
}

const zhCodeLabels = {
  writing: '编写中',
  ready: '就绪',
  copy: '复制代码',
  copied: '已复制'
}

const runtimes: Partial<Record<Locale, Runtime>> = {}

function getDocsLiveRuntime(locale: Locale): Runtime {
  let runtime = runtimes[locale]
  if (!runtime) {
    const isZh = locale === 'zh'
    runtime = createIntelligentMD({
      presets: [
        presetAstra({ layouts: true, skeletons: true, ...(isZh ? { labels: zhLabels } : {}) }),
        presetAstraCodeBlock(isZh ? { labels: zhCodeLabels } : {}),
        presetAstraFunctionPlot(isZh ? { labels: zhLabels } : {})
      ],
      components: {
        Button: docsButtonRegistration,
        ActionBoard: actionBoardRegistration
      }
    })
    runtimes[locale] = runtime
  }
  return runtime
}

const liveCopy = {
  zh: {
    liveBadge: '实时交互',
    streaming: '流式输入中…',
    stream: '流式回放',
    stop: '停止',
    code: '源码',
    hideCode: '收起源码',
    reset: '重置',
    copy: '复制',
    copied: '已复制',
    editorAria: '交互示例源码'
  },
  en: {
    liveBadge: 'Live',
    streaming: 'Streaming…',
    stream: 'Stream',
    stop: 'Stop',
    code: 'Code',
    hideCode: 'Hide code',
    reset: 'Reset',
    copy: 'Copy',
    copied: 'Copied',
    editorAria: 'Interactive example source'
  }
} as const

let liveSerial = 0

function openFinishedSession(code: string, format: 'mdx' | 'mdc', locale: Locale) {
  const id = ++liveSerial
  const session = getDocsLiveRuntime(locale).open({
    documentId: `docs-live-${id}`,
    format
  })
  session.append(code)
  session.finish()
  return { id, session }
}

function LiveSessionStage({ session }: { session: Session }) {
  const frame = useSyncExternalStore(session.subscribe, session.getSnapshot)
  return <>
    <IntelligentMarkdown session={session} skeleton={true} />
    {frame.diagnostics.map((d, i) => (
      <Alert key={i} className="mt-3 break-words" tone="danger">{d.code} · {d.message}</Alert>
    ))}
  </>
}

export function DocsLiveDemo({
  initialCode,
  format,
  title,
  locale,
  defaultShowCode = false
}: {
  initialCode: string
  format: 'mdx' | 'mdc'
  title?: string
  locale: Locale
  defaultShowCode?: boolean
}) {
  const copy = liveCopy[locale]
  const [source, setSource] = useState(initialCode)
  const [streamed, setStreamed] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [showCode, setShowCode] = useState(defaultShowCode)
  const [sessionState, setSessionState] = useState(() => openFinishedSession(initialCode, format, locale))
  const active = useRef<AbortController | null>(null)
  const currentSession = useRef<Session>(sessionState.session)
  const initKey = `${locale}:${format}:${initialCode}`
  const mountedKey = useRef(initKey)

  function stopStream() {
    if (active.current) {
      active.current.abort()
      active.current = null
      currentSession.current.finish()
    }
    setStreaming(false)
  }

  function run(nextSource: string, targetLocale: Locale, stream = false) {
    stopStream()
    currentSession.current.dispose()
    const id = ++liveSerial
    const session = getDocsLiveRuntime(targetLocale).open({
      documentId: `docs-live-${id}`,
      format
    })
    currentSession.current = session
    setSessionState({ id, session })
    if (!stream) {
      session.append(nextSource)
      session.finish()
      return
    }
    const controller = new AbortController()
    active.current = controller
    setStreamed('')
    setStreaming(true)
    void (async () => {
      try {
        for await (const chunk of simulateStream(nextSource, controller.signal)) {
          if (active.current !== controller) return
          setStreamed(prev => prev + chunk)
          session.append(chunk)
          session.flush()
        }
      } finally {
        if (active.current === controller) {
          session.finish()
          active.current = null
          setStreaming(false)
        }
      }
    })()
  }

  useLayoutEffect(() => {
    if (mountedKey.current !== initKey || currentSession.current.getSnapshot().phase === 'disposed') {
      mountedKey.current = initKey
      setSource(initialCode)
      run(initialCode, locale, false)
    }
    return () => {
      active.current?.abort()
      active.current = null
      currentSession.current.dispose()
    }
  }, [initKey])

  const edited = source !== initialCode

  return <div className="docs-live-demo" data-live-format={format}>
    <div className="docs-live-header">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge tone="success">
          <Sparkles size={11} />
          {copy.liveBadge}
        </Badge>
        {title && <span className="truncate text-sm font-medium text-foreground">{title}</span>}
        <Badge variant="outline">{format.toUpperCase()}</Badge>
        {streaming && <Badge tone="info" variant="soft">{copy.streaming}</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {streaming ? (
          <Button size="sm" variant="secondary" onClick={stopStream}>
            <Pause size={13} />{copy.stop}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => run(source, locale, true)}>
            <Play size={13} />{copy.stream}
          </Button>
        )}
        <Button size="sm" variant={showCode ? 'secondary' : 'ghost'} onClick={() => setShowCode(v => !v)}>
          <Code size={13} />{showCode ? copy.hideCode : copy.code}
        </Button>
        {edited && !streaming && (
          <Button size="sm" variant="ghost" onClick={() => {
            setSource(initialCode)
            run(initialCode, locale, false)
          }}>
            <RotateCcw size={13} />{copy.reset}
          </Button>
        )}
        <CopyButton text={source} label={copy.copy} copiedLabel={copy.copied} />
      </div>
    </div>

    <div className="docs-live-stage">
      <LiveSessionStage key={sessionState.id} session={sessionState.session} />
    </div>

    {showCode && (
      <div className="docs-live-editor-wrap">
        <Textarea
          aria-label={title ? `${title} · ${copy.editorAria}` : copy.editorAria}
          className="docs-live-editor"
          value={streaming ? streamed : source}
          readOnly={streaming}
          spellCheck={false}
          rows={Math.min(14, Math.max(4, (streaming ? streamed : source).split('\n').length + 1))}
          onChange={e => {
            const next = e.target.value
            setSource(next)
            run(next, locale, false)
          }}
        />
      </div>
    )}
  </div>
}
