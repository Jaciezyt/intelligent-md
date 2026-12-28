import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let browser: Browser
let base: string

before(async () => {
  server = await createServer({
    root: 'playground',
    mode: 'chat-fixture',
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 }
  })
  await server.listen()
  base = server.resolvedUrls!.local[0]
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

test('official landing site renders live interactive preview, library cards, tabs and theme toggle without Vue/examples overhead', async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', req => requests.push(req.url()))

  await page.goto(base)
  await page.getByRole('heading', { name: '让流式 Markdown 长出可交互的界面' }).waitFor()

  // Live Hero interactive FunctionPlot + MDX/MDC switch + live editing + recovery preset
  const stage = page.locator('#live-demo')
  const editor = stage.getByRole('textbox', { name: '首页演示源码' })
  await stage.locator('svg[role=slider] path').waitFor()
  await stage.getByRole('button', { name: '增加' }).click()
  assert.equal(await stage.locator('.if-values output').textContent(), '5')

  await stage.getByRole('radio', { name: '状态联动' }).click()
  await stage.getByRole('slider', { name: '阅读进度' }).press('ArrowRight')
  await stage.getByText('66%').waitFor()
  await stage.getByRole('button', { name: '标为读完' }).click()
  await stage.getByText('100%').waitFor()

  await stage.getByRole('radio', { name: '局部容错' }).click()
  await stage.getByRole('alert').waitFor()
  const raw = await editor.inputValue()
  await editor.fill(raw.replace('value={120}', 'value={45}'))
  assert.equal(await stage.getByRole('alert').count(), 0)

  await stage.getByRole('radio', { name: 'MDC' }).click()
  assert.match(await editor.inputValue(), /::slider/)

  // Quickstart tabs
  await page.getByRole('tab', { name: 'Reka UI' }).click()
  await page.getByText('SliderRoot').waitFor()
  await page.getByRole('tab', { name: 'AstraFoundry' }).click()
  await page.getByText('@astrafoundry/design/ui').waitFor()

  // Theme toggle
  await page.getByRole('button', { name: '切换到深色主题' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  await page.getByRole('button', { name: '切换到浅色主题' }).click()
  assert.ok(await page.evaluate(() => !document.documentElement.classList.contains('dark')))

  // Responsive mobile layout check
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))

  // Zero examples/ui, Vue, Element Plus, Reka UI, ECharts or Leaflet on landing
  assert.doesNotMatch(requests.join('\n'), /examples\/ui|packages\/vue|element-plus|reka-ui|echarts|leaflet/)
  assert.deepEqual(errors, [])

  // Navigate to each UI library demo directly from the landing page
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.getByRole('link', { name: '进入 Element Plus Demo' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?element/)

  await page.getByRole('link', { name: 'Reka UI' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?reka/)

  await page.getByRole('link', { name: 'AstraFoundry' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?astra/)
})
