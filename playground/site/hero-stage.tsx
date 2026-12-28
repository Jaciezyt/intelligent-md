import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Badge, Button, Panel, Segmented, Textarea } from '@astrafoundry/design/ui'
import { Eye } from '@astrafoundry/icons/eye'
import { FileCode } from '@astrafoundry/icons/file-code'
import { Pause } from '@astrafoundry/icons/pause'
import { Play } from '@astrafoundry/icons/play'
import { RotateCcw } from '@astrafoundry/icons/rotate-ccw'
import { createAstraRuntime } from '../astra/catalog.tsx'
import { DocumentView } from '../astra/document.tsx'
import type { Format, Turn } from '../astra/session.ts'
import { simulateStream } from '../shared/stream.ts'
import { heroPresets, heroSource, type HeroPresetId } from './content.ts'

const runtime = createAstraRuntime()

export function HeroStage() {
  const [preset, setPreset] = useState<HeroPresetId>('plot')
  const [format, setFormat] = useState<Format>('mdx')
  const [source, setSource] = useState(() => heroSource('plot', 'mdx'))
  const [streaming, setStreaming] = useState(false)
  const [turn, setTurn] = useState<Turn | null>(null)
  const serial = useRef(0)
  const active = useRef<AbortController | null>(null)
  const currentSession = useRef<Turn['session'] | null>(null)

  function stopStream() {
    active.current?.abort()
    active.current = null
    setStreaming(false)
  }

  function run(nextFormat: Format, nextSource: string, stream = false) {
    stopStream()
    currentSession.current?.dispose()
    const id = ++serial.current
    const session = runtime.open({ documentId: 'hero-' + id, format: nextFormat })
    currentSession.current = session
    const nextTurn: Turn = {
      id,
      session,
      format: nextFormat,
      question: '',
      source: stream ? '' : nextSource,
      completed: false,
      animate: stream
    }
    setTurn(nextTurn)
    if (!stream) {
      session.append(nextSource)
      session.finish()
      return
    }
    const controller = new AbortController()
    active.current = controller
    setStreaming(true)
    void (async () => {
      try {
        for await (const chunk of simulateStream(nextSource, controller.signal)) {
          if (active.current !== controller) return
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
    run('mdx', heroSource('plot', 'mdx'))
    return () => {
      active.current?.abort()
      currentSession.current?.dispose()
    }
  }, [])

  useEffect(() => {
    // Keep session lifecycle scoped to the mounted hero preview.
    return () => {
      active.current?.abort()
    }
  }, [])

  function selectPreset(next: HeroPresetId) {
    setPreset(next)
    const nextSource = heroSource(next, format)
    setSource(nextSource)
    run(format, nextSource)
  }

  function selectFormat(next: Format) {
    if (next === format) return
    setFormat(next)
    const nextSource = heroSource(preset, next)
    setSource(nextSource)
    run(next, nextSource)
  }

  function handleEdit(value: string) {
    setSource(value)
    run(format, value)
  }

  function reset() {
    const fresh = heroSource(preset, format)
    setSource(fresh)
    run(format, fresh)
  }

  const currentMeta = heroPresets.find(item => item.id === preset)!

  return <section id="live-demo" aria-label="交互式实时预览" className="mt-10 scroll-mt-24">
    <div className="rounded-3xl border border-border bg-canvas bg-dot-grid p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="max-w-full overflow-x-auto scrollbar-hide">
          <Segmented
            label="演示场景"
            value={preset}
            onValueChange={v => selectPreset(v as HeroPresetId)}
            options={heroPresets.map(item => ({ value: item.id, label: item.label }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <fieldset disabled={streaming}>
            <Segmented
              label="文档格式"
              value={format}
              onValueChange={v => selectFormat(v as Format)}
              options={[{ value: 'mdx', label: 'MDX' }, { value: 'mdc', label: 'MDC' }]}
            />
          </fieldset>
          {streaming
            ? <Button size="sm" variant="secondary" onClick={stopStream}><Pause size={14} />停止回放</Button>
            : <Button size="sm" onClick={() => run(format, source, true)}><Play size={14} />流式回放</Button>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <Panel material="flat" className="flex min-h-[380px] flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileCode size={16} />
              <span>{format.toUpperCase()} 源码</span>
              <Badge variant="outline">可编辑</Badge>
            </div>
            <Button size="sm" variant="ghost" disabled={streaming} onClick={reset}>
              <RotateCcw size={14} />重置
            </Button>
          </div>
          <Textarea
            aria-label="首页演示源码"
            className="site-stage-editor min-h-[320px] flex-1 p-4"
            value={source}
            readOnly={streaming}
            spellCheck={false}
            onChange={e => handleEdit(e.target.value)}
          />
        </Panel>

        <Panel material="flat" className="flex min-h-[380px] flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Eye size={16} />
              <span>实时渲染</span>
            </div>
            <Badge tone={streaming ? 'info' : 'success'} variant="soft">
              {streaming ? '流式输入中…' : 'AstraFoundry React'}
            </Badge>
          </div>
          <div className="site-preview min-h-[320px] flex-1 overflow-auto p-5 sm:p-6">
            {turn && <DocumentView key={turn.id} turn={turn} />}
          </div>
        </Panel>
      </div>

      <p className="mt-3 px-1 text-sm text-muted-foreground">{currentMeta.hint}</p>
    </div>
  </section>
}
