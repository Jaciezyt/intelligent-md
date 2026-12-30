import { computed, nextTick, ref, shallowReactive, shallowRef } from 'vue'
import type { OpenOptions, Runtime, Session } from '@intelligent-md/runtime'
import { blurIn } from '../blur-in.ts'
import { clearByok, loadByok, saveByok, type ByokConfig } from './byok.ts'
import { streamReply, type PromptMessage } from './stream.ts'

export { localModel } from './stream.ts'

export type Turn = {
  id: number
  question: string
  source: string
  session: Session
  slots: ReturnType<typeof blurIn>
  error: string
  completed: boolean
  format: OpenOptions['format']
  diagnostics: string[]
  prompt?: PromptMessage[]
}

function createTurn(id: number, question: string, session: Session, format: OpenOptions['format'], instant: boolean) {
  const turn = shallowReactive<Turn>({
    id,
    question,
    session,
    format,
    slots: instant ? undefined : blurIn(),
    source: '',
    error: '',
    completed: false,
    diagnostics: []
  })
  session.subscribe(frame => {
    turn.diagnostics = frame.diagnostics.map(d => d.code + ' · ' + d.message)
  })
  return turn
}

type ConversationMessages = {
  stoppedChat: string
  stoppedReplay: string
  failed: string
}

const defaultMessages: ConversationMessages = {
  stoppedChat: '已停止生成',
  stoppedReplay: '已停止回放',
  failed: '请求失败，请重试。'
}

export function createConversation(
  runtime: Runtime | (() => Runtime),
  scrollElement: () => HTMLElement | undefined,
  initialState?: OpenOptions['initialState'],
  getMessages: () => ConversationMessages = () => defaultMessages
) {
  const format = ref<OpenOptions['format']>(new URLSearchParams(location.search).has('mdc') ? 'mdc' : 'mdx')
  const proxyModel = ref<string | null>()
  const byok = ref<ByokConfig | null>(loadByok())
  const connected = ref(false)
  const loading = shallowRef<AbortController>()
  const draft = ref('')
  const turns = shallowReactive<Turn[]>([])
  let serial = 0

  const model = computed(() => proxyModel.value || byok.value?.model || null)
  const sourceMode = computed<'proxy' | 'byok' | 'none'>(() =>
    proxyModel.value ? 'proxy' : byok.value ? 'byok' : 'none')

  function setCredentials(config: ByokConfig) {
    byok.value = saveByok(config)
  }

  function removeCredentials() {
    clearByok()
    byok.value = null
  }

  function clear() {
    loading.value?.abort()
    loading.value = undefined
    for (const turn of turns.splice(0)) turn.session.dispose()
    draft.value = ''
  }

  function follow(force = false) {
    const el = scrollElement()
    if (!el || (!force && el.scrollHeight - el.scrollTop - el.clientHeight > 100)) return
    void nextTick(() => el.scrollTo(0, el.scrollHeight))
  }

  function canSend(question: string) {
    return !!question && connected.value && !!model.value
  }

  async function send(question: string, source?: string, instant = false) {
    question = question.trim()
    const live = source === undefined
    if (loading.value || (live && !canSend(question))) return
    if (!live) clear()
    const activeRuntime = typeof runtime === 'function' ? runtime() : runtime
    const options = { documentId: 'chat-' + ++serial, format: format.value }
    const session = activeRuntime.open({ ...options, recoverDisplayProps: live, initialState })
    const turn = createTurn(serial, question, session, format.value, instant)
    turns.push(turn)
    draft.value = ''
    if (!live && instant) {
      turn.source = source
      session.append(source)
      session.finish()
      return
    }

    const request = new AbortController()
    loading.value = request
    follow(true)
    const append = (text: string) => {
      if (session.getSnapshot().phase !== 'open') return
      turn.source += text
      session.append(text)
      session.flush()
      follow()
    }
    try {
      const input = source ?? {
        contract: activeRuntime.generatePrompt(options),
        turns,
        question,
        byok: proxyModel.value ? null : byok.value
      }
      await streamReply(input, request.signal, append, messages => {
        turn.prompt = messages
      })
      turn.completed = live && !request.signal.aborted
    } catch (error) {
      turn.error = error instanceof Error ? error.message : getMessages().failed
    } finally {
      if (request.signal.aborted) {
        const msg = getMessages()
        turn.error = live ? msg.stoppedChat : msg.stoppedReplay
      }
      session.finish()
      if (loading.value === request) {
        loading.value = undefined
        follow()
      }
    }
  }

  function regenerate() {
    if (loading.value || !connected.value) return
    const turn = turns.pop()
    if (!turn) return
    turn.session.dispose()
    void send(turn.question)
  }

  return {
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
  }
}
