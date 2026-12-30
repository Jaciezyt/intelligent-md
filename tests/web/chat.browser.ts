import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer as http, type ServerResponse } from 'node:http'
import { once } from 'node:events'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'

const calls: { url?: string; auth?: string; model: string; stream: boolean; messages: { role: string; content: string }[] }[] = []
let browser: Browser
let vite: ViteDevServer
let noProxyVite: ViteDevServer
let waiting: ServerResponse
let upstreamPort = 0
const key = 'fixture-only-local-chat'
const delta = (text: string) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\r\n\r\n'

const upstream = http(async (req, res) => {
  // Allow browser CORS preflight so BYOK direct-connect tests can reach this local mock server.
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()
    return
  }
  let body = ''
  for await (const data of req) body += data
  const request = JSON.parse(body)
  calls.push({ ...request, url: req.url, auth: req.headers.authorization })
  const user = request.messages.at(-1).content
  if (user === '失败') {
    res.writeHead(429)
    res.end(key)
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
  if (user === '多条曲线') {
    res.end(delta('<FunctionPlot\n  curves={[{"expression":"1/x"},{"expression":"oops(x)"},{"expression":"sqrt(x)"}]}\n/>\n\n后文') + 'data: [DONE]\n\n')
    return
  }
  if (user === '展示属性容错') {
    waiting = res
    const source = String.raw`::function-plot{:title="图像 $\\cos x$" xMin=-4 xMax=4 cursor=1.5707963267948966 curves='[{"expression":"cos(x)","label":"$\\cos x$"}]'}
::`
    res.write(delta(source + '\n'))
    return
  }
  if (user === '暂停' || user === '逐字') {
    waiting = res
    res.write(delta(user === '逐字' ? '你好 👩🏽‍🚀 e\u0301' : '## 先到达\n\n<Slider label="音量" bind="vol" value={30} />\n\n'))
    return
  }
  if (user === '截断') {
    res.end(delta('收到半段'))
    return
  }
  res.end(delta('## 已直连\n\n<Badge tone="success">BYOK 成功</Badge>\n') + 'data: [DONE]\n\n')
})

before(async () => {
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  const addr = upstream.address()
  assert.ok(addr && typeof addr === 'object')
  upstreamPort = addr.port
  process.env.OPENAI_MODEL = 'local-test'
  process.env.OPENAI_API_KEY = key
  process.env.OPENAI_BASE_URL = 'http://127.0.0.1:' + upstreamPort + '/v1/'
  vite = await createServer({ root: 'playground', logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
  await vite.listen()

  delete process.env.OPENAI_MODEL
  delete process.env.OPENAI_API_KEY
  delete process.env.OPENAI_BASE_URL
  noProxyVite = await createServer({ root: 'playground', mode: 'no-proxy', logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
  await noProxyVite.listen()

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await vite?.close()
  await noProxyVite?.close()
  upstream.closeAllConnections()
  upstream.close()
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const send = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: '消息' }).fill(text)
  await button(page, '发送').click()
}

test('local proxy streams before EOF, cancels upstream on stop, hides API key and recovers display props', async t => {
  const page = await browser.newPage({ locale: 'zh-CN' })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const base = vite.resolvedUrls!.local[0]
  const clientData: string[] = []
  page.on('request', r => clientData.push(r.postData() ?? '', JSON.stringify(r.headers())))

  await page.goto(base + '?astra&chat')
  await send(page, '暂停')
  await page.getByRole('heading', { name: '先到达' }).waitFor()
  await page.getByRole('slider', { name: '音量' }).press('ArrowRight')
  assert.equal(await page.getByRole('slider', { name: '音量' }).getAttribute('aria-valuenow'), '31')
  assert.equal(calls[0].auth, 'Bearer ' + key)
  waiting.end(delta('后文') + 'data: [DONE]\n\n')
  await button(page, '重新生成').waitFor()
  assert.match(await page.locator('article').last().innerText(), /后文/)

  await send(page, '暂停')
  await page.locator('article').last().getByRole('heading', { name: '先到达' }).waitFor()
  const cancelled = once(waiting, 'close', { signal: AbortSignal.timeout(5000) })
  await button(page, '停止生成').click()
  await cancelled
  await page.getByText('已停止生成').waitFor()

  await send(page, '截断')
  await page.getByText(/回复中断/).waitFor()

  await send(page, '失败')
  await page.getByText(/请求过于频繁/).waitFor()
  assert.ok(!clientData.join('').includes(key))
  assert.ok(!(await page.content()).includes(key))

  // MDC display prop recovery while streaming
  await page.getByRole('radio', { name: 'MDC', exact: true }).click()
  await send(page, '展示属性容错')
  await page.locator('article').last().locator('.if-values .katex').waitFor()
  assert.equal(await page.locator('article').last().locator('.if-values output').textContent(), '0')
  waiting.end(delta('\n## 容错完成') + 'data: [DONE]\n\n')
  await page.locator('article').last().getByRole('heading', { name: '容错完成' }).waitFor()
})

test('grapheme blur-in staggers incoming characters, respects reducedMotion and isolates broken plot curves', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', reducedMotion: 'no-preference' })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.goto(vite.resolvedUrls!.local[0] + '?astra&chat')
  const pause = await page.addStyleTag({ content: '.stream-char { animation-play-state: paused !important }' })
  await send(page, '逐字')
  const paragraph = page.locator('article p').last()
  const letters = paragraph.locator('.stream-char')
  await letters.first().waitFor()
  assert.deepEqual(await letters.allTextContents(), ['你', '好', '👩🏽‍🚀', 'e\u0301'])
  const delays = await letters.evaluateAll(chars => chars.map(c => parseFloat(getComputedStyle(c).animationDelay)))
  assert.ok(delays.every((delay, i) => i === 0 || delay > delays[i - 1]))
  await pause.evaluate(el => (el as HTMLStyleElement).remove())
  await letters.first().waitFor({ state: 'detached' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  waiting.end(delta(' **完成**') + 'data: [DONE]\n\n')
  await button(page, '重新生成').waitFor()
  assert.equal(await paragraph.locator('strong').textContent(), '完成')
  assert.equal(await letters.count(), 0)

  await send(page, '多条曲线')
  await page.locator('article').last().getByText('后文').waitFor()
  const outputs = page.locator('article').last().locator('.if-values output')
  assert.deepEqual(await outputs.allTextContents(), ['未定义', '表达式不支持', '0'])
  assert.equal(await page.locator('article').last().locator('.imd-function path').count(), 2)
})

test('BYOK credentials allow direct OpenAI-compatible chat without a local dev proxy', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1024, height: 800 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.goto(noProxyVite.resolvedUrls!.local[0] + '?astra&chat')
  await page.getByText('连接 OpenAI 兼容模型').waitFor()
  await page.getByLabel('接口地址（Base URL）').fill('http://127.0.0.1:' + upstreamPort + '/v1')
  await page.getByLabel('模型名称（Model）').fill('byok-test-model')
  await page.getByLabel('API Key（本机 Ollama 可留空）').fill('sk-byok-demo')
  await button(page, '保存并连接').click()
  await page.getByText('BYOK · byok-test-model').waitFor()
  await send(page, '测试直连')
  await page.getByText('BYOK 成功').waitFor()
  assert.equal(calls.at(-1)?.model, 'byok-test-model')
  assert.equal(calls.at(-1)?.auth, 'Bearer sk-byok-demo')
  await button(page, '模型凭据').click()
  await button(page, '清除凭据').click()
  await page.getByText('连接 OpenAI 兼容模型').waitFor()
})
