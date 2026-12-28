import { resolveEndpoint, type ByokConfig } from './byok.ts'
import { buildPromptMessages, type ChatMessage, type PromptMessage } from './prompt.ts'

export type { ChatMessage as Message, PromptMessage }

export async function* simulateStream(text: string, signal?: AbortSignal) {
  const chars = [...text]
  const chunkSize = 4
  for (let i = 0; i < chars.length; i += chunkSize) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, 60))
    if (signal?.aborted) return
    yield chars.slice(i, i + chunkSize).join('')
  }
}

// Keep incomplete UTF-8, CRLF and event boundaries across network reads.
async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let tail = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      tail += decoder.decode(value, { stream: !done })
      const parts = tail.split('\n')
      tail = parts.pop()!
      for (const line of parts) yield line.replace(/\r$/, '')
      if (tail.length > 512000) throw new Error('line limit')
      if (done) break
    }
    if (tail) yield tail.replace(/\r$/, '')
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function* events(body: ReadableStream<Uint8Array>) {
  let data = ''
  for await (const line of lines(body)) {
    if (line.startsWith('data:')) data += line.slice(5).trimStart() + '\n'
    if (data.length > 512000) throw new Error('event limit')
    if (line === '' && data) {
      yield data.trim()
      data = ''
    }
  }
  if (data) yield data.trim()
}

export async function* streamText(body: ReadableStream<Uint8Array>) {
  let length = 0
  let finished = false
  for await (const data of events(body)) {
    if (data === '[DONE]') {
      finished = true
      break
    }
    const event = JSON.parse(data)
    if (event.error || !Array.isArray(event.choices)) throw new Error('stream')
    const choice = event.choices[0]
    const text = choice?.delta?.content ?? choice?.delta?.refusal
    if (typeof text === 'string' && text) {
      length += text.length
      if (length > 65536) throw new Error('response limit')
      yield text
    }
    if (choice?.finish_reason != null) {
      if (choice.finish_reason !== 'stop') throw new Error('incomplete')
      finished = true
    }
  }
  if (!finished || !length) throw new Error('empty or truncated')
}

const statusErrors: Record<number, string> = {
  400: '消息过长或格式有误，请新建对话后再试。',
  401: '模型认证失败，请检查密钥。',
  403: '访问被拒绝，请检查接口地址和模型权限。',
  429: '请求过于频繁，请稍后重试。',
  503: '请先配置模型凭据或本机代理。',
  504: '模型响应超时。'
}

export async function* chat(contract: string, messages: ChatMessage[], signal: AbortSignal,
  onPrompt: (messages: PromptMessage[]) => void) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ contract, messages })
  })
  if (!res.ok || !res.body) {
    if (res.headers.get('content-type')?.includes('application/json')) {
      const { prompt } = await res.json()
      if (prompt) onPrompt(prompt)
    }
    throw new Error(statusErrors[res.status] ?? '未能连接流式接口，请检查本机配置。')
  }
  for await (const line of lines(res.body)) {
    if (!line) continue
    const event = JSON.parse(line)
    if (event.prompt) {
      onPrompt(event.prompt)
      continue
    }
    if (event.done) return
    if (typeof event.delta !== 'string') break
    yield event.delta as string
  }
  throw new Error('回复中断或为空，已保留收到的内容。')
}

async function* byokChat(
  contract: string,
  messages: ChatMessage[],
  config: ByokConfig,
  signal: AbortSignal,
  onPrompt: (messages: PromptMessage[]) => void
) {
  const endpoint = resolveEndpoint(config.baseUrl)
  if (!endpoint) throw new Error('模型接口地址无效，请检查设置。')
  const prompt = buildPromptMessages(contract, messages)
  onPrompt(prompt)
  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(config.apiKey && { Authorization: 'Bearer ' + config.apiKey })
      },
      body: JSON.stringify({ model: config.model, stream: true, messages: prompt })
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('浏览器直连接口失败，请检查地址、网络或接口是否允许 CORS。', { cause: error })
  }
  if (!res.ok || !res.body) {
    throw new Error(statusErrors[res.status] ?? `上游返回错误（HTTP ${res.status}），请检查模型名称与权限。`)
  }
  try {
    for await (const delta of streamText(res.body)) yield delta
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('回复中断或为空，已保留收到的内容。', { cause: error })
  }
}

type MessageTurn = { question: string; source: string; completed: boolean }

export async function localModel() {
  if (!import.meta.env.DEV) return null
  try {
    const status = await fetch('/api/chat/status')
    if (status.ok) return ((await status.json()).model as string | null) ?? null
  } catch { /* Local examples and BYOK still work without the dev proxy. */ }
  return null
}

function history(turns: readonly MessageTurn[], question: string) {
  const result: ChatMessage[] = [{ role: 'user', content: question }]
  let available = 90000 - question.length
  for (const turn of [...turns].reverse()) {
    if (!turn.completed) continue
    available -= turn.question.length + turn.source.length
    if (available < 0 || result.length === 21) break
    result.unshift({ role: 'user', content: turn.question }, { role: 'assistant', content: turn.source })
  }
  return result
}

// Merge tiny network deltas to avoid parsing the full reply once per token.
async function readStream(output: AsyncIterable<string>, append: (text: string) => void) {
  let buffer = ''
  let timer: number | undefined
  const flush = () => {
    timer = undefined
    if (buffer) append(buffer)
    buffer = ''
  }
  try {
    for await (const text of output) {
      buffer += text
      timer ??= window.setTimeout(flush, 30)
    }
  } finally {
    window.clearTimeout(timer)
    flush()
  }
}

export type StreamRequest = string | {
  contract: string
  turns: readonly MessageTurn[]
  question: string
  byok?: ByokConfig | null
}

export async function streamReply(
  request: StreamRequest,
  signal: AbortSignal,
  append: (text: string) => void,
  onPrompt: (messages: PromptMessage[]) => void
) {
  if (typeof request === 'string') {
    for await (const chunk of simulateStream(request, signal)) append(chunk)
    return
  }
  const messages = history(request.turns, request.question)
  const output = request.byok
    ? byokChat(request.contract, messages, request.byok, signal, onPrompt)
    : chat(request.contract, messages, signal, onPrompt)
  await readStream(output, append)
}
