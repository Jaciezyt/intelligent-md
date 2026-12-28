import type { IncomingMessage, ServerResponse } from 'node:http'
import { once } from 'node:events'
import { buildPromptMessages } from './prompt.ts'
import { streamText } from './stream.ts'

type Config = Record<string, string | undefined>
const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])

function settings(env: Config) {
  try {
    const url = new URL(env.OPENAI_BASE_URL || 'https://api.openai.com/v1')
    const key = env.OPENAI_API_KEY?.trim()
    const model = env.OPENAI_MODEL?.trim()
    const local = loopback.has(url.hostname)
    if (!model || (!key && !local) || url.username || url.password || url.search || url.hash) return
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return
    const path = url.pathname.replace(/\/+$/, '')
    url.pathname = path.endsWith('/chat/completions') ? path : path + '/chat/completions'
    return { url, key, model }
  } catch { return }
}

function isLocal(req: IncomingMessage) {
  const host = req.headers.host
  return !!host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
    && ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && (!req.headers.origin || ['http://' + host, 'https://' + host].includes(req.headers.origin))
    && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
}

async function readChat(req: IncomingMessage) {
  const pieces: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 512 * 1024) throw new Error('limit')
    pieces.push(chunk)
  }
  const { messages, contract } = JSON.parse(Buffer.concat(pieces).toString('utf8'))
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 21 || messages.length % 2 === 0
    || typeof contract !== 'string' || contract.length > 64000) throw new Error('request')
  const history = messages.map((message, i) => {
    const role = i % 2 ? 'assistant' as const : 'user' as const
    if (message?.role !== role || typeof message.content !== 'string' || !message.content.trim()
      || message.content.length > (i % 2 ? 65536 : 8000)) throw new Error('message')
    return { role, content: message.content }
  })
  return buildPromptMessages(contract, history)
}

// Installed in the Vite development server only. Neither credentials nor arbitrary
// upstream errors are sent to the browser. Clients cannot choose a destination.
export function chatMiddleware(env: Config) {
  const config = settings(env)
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'no-store')
    const fail = (status: number, prompt?: unknown) => {
      if (prompt) res.setHeader('Content-Type', 'application/json')
      res.writeHead(status)
      res.end(prompt ? JSON.stringify({ prompt }) : undefined)
    }
    if (!isLocal(req)) return fail(403)
    if (req.method === 'GET' && req.url === '/status') {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ model: config?.model ?? null }))
      return
    }
    if (req.method !== 'POST' || req.url !== '/' || req.headers['content-type'] !== 'application/json') return fail(400)
    if (!config) return fail(503)
    const stop = new AbortController()
    res.once('close', () => stop.abort())
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(120000)])
    let messages
    try {
      messages = await readChat(req)
    } catch {
      return fail(400)
    }
    try {
      const upstream = await fetch(config.url, {
        method: 'POST',
        signal,
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(config.key && { Authorization: 'Bearer ' + config.key }) },
        body: JSON.stringify({ model: config.model, stream: true, messages })
      })
      if (!upstream.ok || !upstream.body || !upstream.headers.get('content-type')?.includes('text/event-stream')) {
        await upstream.body?.cancel()
        return fail([401, 403, 429].includes(upstream.status) ? upstream.status : 502, messages)
      }
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'X-Accel-Buffering': 'no' })
      // Echo only the exact messages sent upstream, never headers or upstream error bodies.
      res.write(JSON.stringify({ prompt: messages }) + '\n')
      for await (const delta of streamText(upstream.body)) {
        if (!res.write(JSON.stringify({ delta }) + '\n')) await once(res, 'drain', { signal })
      }
      res.end('{"done":true}\n')
    } catch {
      if (res.destroyed) return
      if (!res.headersSent) return fail(signal.aborted ? 504 : 502, messages)
      res.end('{"error":true}\n')
    } finally { stop.abort() }
  }
}
