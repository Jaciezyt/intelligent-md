import { createServer } from 'node:http'
import { once } from 'node:events'
import { basics, example as elementExample, topics as elementTopics } from '../element/examples.ts'
import { example as astraExample, topics as astraTopics } from '../astra/examples.ts'
import { example as rekaExample, topics as rekaTopics } from '../reka/examples.ts'
import { libraryFor, requestsMeanValue } from './prompt.ts'
import { simulateStream } from './stream.ts'

const richPatterns = [/柱状|线程|python/i, /财务|指标|现金流/, /747|翼尖|飞机/, /机场|航站楼|T3/i, /数学|证明|黎曼|lean/i, /杭州|西湖|地图/]

export function richTopic(question: string) {
  if (requestsMeanValue(question)) return 0
  if (/二次函数|抛物线|quadratic|parabola/i.test(question)) return 7
  if (/正弦|余弦|三角函数|函数对比|\b(?:sin|cos)/i.test(question)) return 8
  const hit = richPatterns.findIndex(pattern => pattern.test(question))
  return hit < 0 ? -1 : hit + 1
}

export function elementTopic(question: string) {
  const preset = elementTopics.findIndex(([name, prompt]) => name === question || prompt === question)
  if (preset >= 0) return preset
  const basic = [/阅读|读书/, /周报|项目/, /时间线|行程|半日游/, /反馈|问卷|评分/].findIndex(pattern => pattern.test(question))
  if (basic >= 0) return basic
  const original = richTopic(question)
  if (original >= 0) return basics.length + original
  return /滑块/.test(question) ? 0 : -1
}

export function astraTopic(question: string) {
  const preset = astraTopics.findIndex(([name, prompt]) => name === question || prompt === question)
  if (preset >= 0) return preset
  if (/正弦|余弦|三角函数|函数对比|\b(?:sin|cos)/i.test(question)) return astraTopics.findIndex(([, , id]) => id === 'functions')
  if (/二次函数|抛物线|函数图像?|quadratic|parabola|x(?:\^2|²)/i.test(question)) return astraTopics.findIndex(([, , id]) => id === 'quadratic')
  return [/阅读|读书|滑块/, /发布|周报|上线/, /反馈|问卷|评分/, /杭州|行程|西湖/].findIndex(p => p.test(question))
}

export function rekaTopic(question: string) {
  const preset = rekaTopics.findIndex(([name, prompt]) => name === question || prompt === question)
  if (preset >= 0) return preset
  if (/正弦|余弦|三角函数|函数对比|\b(?:sin|cos)/i.test(question)) return rekaTopics.findIndex(([, , id]) => id === 'functions')
  if (/二次函数|抛物线|函数图像?|quadratic|parabola|x(?:\^2|²)/i.test(question)) return rekaTopics.findIndex(([, , id]) => id === 'quadratic')
  if (/杭州|西湖|地图|路线|标记|POI/i.test(question)) return rekaTopics.findIndex(([, , id]) => id === 'map')
  if (/布局|网格|路线/.test(question)) return rekaTopics.findIndex(([, , id]) => id === 'layout')
  if (/开关|手风琴|折叠|原语/.test(question)) return rekaTopics.findIndex(([, , id]) => id === 'controls')
  return /阅读|读书|滑块/.test(question) ? 0 : -1
}

const replies = {
  astra: { topic: astraTopic, render: astraExample },
  element: { topic: elementTopic, render: elementExample },
  reka: { topic: rekaTopic, render: rekaExample }
}

// The fixture exercises the real HTTP path, including aborts. It never invokes a model.
export async function startFixture() {
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
        res.writeHead(404).end()
        return
      }
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 512000) throw new Error('limit')
      }
      const { messages, stream } = JSON.parse(raw)
      if (stream !== true || !Array.isArray(messages)) throw new Error('request')
      const schema = JSON.parse(messages[0].content.split('\n').at(-1))
      const users = messages.filter(m => m.role === 'user')
      const question = users.at(-1).content
      const { topic, render } = replies[libraryFor(schema.components)]
      const index = topic(question)
      const response = index < 0 ? '本地测试端点只提供预设内容。请点击下方的话题，然后发送问题。'
        : render(index, schema.format)
      const text = '本地模拟 · 第 ' + users.length + ' 轮\n\n' + response
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' })
      for await (const content of simulateStream(text)) {
        if (res.destroyed) return
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n')
      }
      res.end('data: [DONE]\n\n')
    } catch { res.writeHead(400).end() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local port')
  return {
    config: { OPENAI_BASE_URL: 'http://127.0.0.1:' + address.port + '/v1', OPENAI_MODEL: '本地模拟 · 预设回复' },
    close() {
      server.close()
      server.closeAllConnections()
    }
  }
}
