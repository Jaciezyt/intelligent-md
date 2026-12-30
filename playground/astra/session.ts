import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { OpenOptions, Session } from '@intelligent-md/runtime'
import { clearByok, loadByok, saveByok, type ByokConfig } from '../shared/byok.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'
import { createSamples } from '../shared/playground.ts'
import { localModel, streamReply, type PromptMessage } from '../shared/stream.ts'
import { getAstraRuntime } from './catalog.tsx'
import { example, samples, topics } from './examples.ts'

export type Format = OpenOptions['format']
export type Turn = {
  session: Session
  id: number
  format: Format
  question: string
  source: string
  completed: boolean
  animate: boolean
  error?: string
  prompt?: PromptMessage[]
}

export const runtime = getAstraRuntime('zh')

function follow(el: HTMLElement | null, force = false) {
  if (!el || (!force && el.scrollHeight - el.scrollTop - el.clientHeight > 100)) return
  requestAnimationFrame(() => el.scrollTo(0, el.scrollHeight))
}

function useConversation(locale: Locale) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(false)
  const serial = useRef(0)
  const active = useRef<AbortController | null>(null)
  const sessions = useRef<Turn[]>([])
  const thread = useRef<HTMLDivElement>(null)
  const localeRef = useRef(locale)
  localeRef.current = locale

  function dispose(keep = 0) {
    active.current?.abort()
    active.current = null
    for (const turn of sessions.current.splice(keep)) turn.session.dispose()
  }
  useLayoutEffect(() => () => dispose(), [])

  function clear() {
    dispose()
    setTurns([])
    setLoading(false)
  }

  async function start(format: Format, question: string, source?: string, stream = false, byok?: ByokConfig | null) {
    const live = source === undefined
    if (live && active.current) return
    if (!live) dispose()
    const currentLocale = localeRef.current
    const activeRuntime = getAstraRuntime(currentLocale)
    const copy = playgroundCopy[currentLocale]
    const id = ++serial.current
    const options = { documentId: 'astra-' + id, format }
    const session = activeRuntime.open({ ...options, recoverDisplayProps: live })
    const turn: Turn = {
      id,
      session,
      format,
      question: question.trim(),
      source: '',
      completed: false,
      animate: stream || live
    }
    sessions.current.push(turn)
    setTurns([...sessions.current])
    setLoading(turn.animate)
    if (!live && !stream) {
      turn.source = source
      session.append(source)
      session.finish()
      return
    }

    const request = new AbortController()
    active.current = request
    follow(thread.current, true)
    const append = (delta: string) => {
      if (active.current !== request) return
      turn.source += delta
      session.append(delta)
      session.flush()
      follow(thread.current)
    }
    try {
      const input = source ?? {
        contract: activeRuntime.generatePrompt(options),
        turns: sessions.current,
        question: turn.question,
        byok
      }
      await streamReply(input, request.signal, append, messages => {
        if (active.current !== request) return
        turn.prompt = messages
        setTurns([...sessions.current])
      })
      turn.completed = live && !request.signal.aborted
    } catch (error) {
      turn.error = error instanceof Error ? error.message : copy.requestFailed
    } finally {
      if (active.current === request) {
        if (request.signal.aborted) turn.error = live ? copy.stoppedChat : copy.stoppedReplay
        session.finish()
        active.current = null
        setLoading(false)
        setTurns([...sessions.current])
        follow(thread.current)
      }
    }
  }

  return { turns, thread, loading, start, clear, dispose, stop: () => active.current?.abort() }
}

export function usePlayground(locale: Locale = 'zh') {
  const [documents] = useState(() => createSamples(samples, example))
  const [page, setPage] = useState(() => ({
    live: documents.live,
    sample: Math.max(0, documents.preset),
    format: documents.format
  }))
  const { live, format, sample } = page
  const [proxyModel, setProxyModel] = useState<string | null>()
  const [byok, setByok] = useState<ByokConfig | null>(() => loadByok())
  const [draft, setDraft] = useState(() => (documents.live ? topics[documents.preset]?.[1] ?? '' : ''))
  const [source, setSource] = useState(() => example(Math.max(0, documents.preset), documents.format))
  const { turns, thread, loading, start, clear, dispose, stop } = useConversation(locale)
  const prevLocale = useRef(locale)

  const model = proxyModel === undefined ? (byok?.model ?? undefined) : (proxyModel || byok?.model || null)
  let sourceMode: 'proxy' | 'byok' | 'none' = 'none'
  if (proxyModel) sourceMode = 'proxy'
  else if (byok) sourceMode = 'byok'

  useLayoutEffect(() => {
    if (!documents.live) {
      const initialSample = Math.max(0, documents.preset)
      void start(documents.format, '', example(initialSample, documents.format), documents.stream)
    }
  }, [])
  useEffect(() => {
    void localModel().then(value => setProxyModel(value ?? null))
  }, [])
  useEffect(() => {
    if (prevLocale.current === locale) return
    prevLocale.current = locale
    if (!live && !loading) void start(format, '', source)
  }, [locale])

  function navigate(next: typeof page) {
    documents.navigate(next.sample, next.format, next.live)
    setPage(next)
    if (next.live) {
      if (!live) {
        clear()
        setDraft(topics[sample]?.[1] ?? '')
      }
    } else {
      const text = documents.read(next.sample, next.format)
      setSource(text)
      void start(next.format, '', text, !live && samples[next.sample][2] === 'stream')
    }
  }

  function edit(text?: string) {
    documents.write(sample, format, text)
    const value = text ?? example(sample, format)
    setSource(value)
    void start(format, '', value)
  }

  function send(regenerate = false) {
    if (loading || !model) return
    const question = regenerate ? turns.at(-1)?.question : draft.trim()
    if (!question) return
    if (regenerate) dispose(turns.length - 1)
    setDraft('')
    void start(format, question, undefined, false, proxyModel ? null : byok)
  }

  return {
    ...page,
    runtime: getAstraRuntime(locale),
    turns,
    thread,
    loading,
    stop,
    draft,
    setDraft,
    model,
    byok,
    sourceMode,
    setCredentials: (config: ByokConfig) => setByok(saveByok(config)),
    removeCredentials() {
      clearByok()
      setByok(null)
    },
    send,
    source,
    edit,
    replay: () => start(format, '', source, true),
    clear() {
      clear()
      setDraft('')
    },
    select: (sample: number) => navigate({ ...page, sample }),
    changeFormat: (format: Format) => { if (!loading && format !== page.format) navigate({ ...page, format }) },
    switchMode: (live: boolean) => { if (live !== page.live) navigate({ ...page, live }) }
  }
}

export type Playground = ReturnType<typeof usePlayground>
