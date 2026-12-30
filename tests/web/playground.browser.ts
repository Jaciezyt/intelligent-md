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

test('AstraFoundry Playground supports built-in Grid layouts, image galleries and bilingual en/zh switching', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  await page.goto(base + '?astra&example=layout')
  await page.getByRole('textbox', { name: 'Document source' }).waitFor()
  await page.locator('article [data-imd-component="Grid"]').waitFor()
  assert.equal(await page.locator('article [data-imd-component="Card"]').count(), 2)

  // Open Aircraft Gallery and verify playground-local native <img> fallback renders local media keys
  await page.getByRole('combobox', { name: 'Example topic' }).click()
  await page.getByRole('option', { name: 'Aircraft Gallery' }).click()
  await page.locator('article').getByRole('img', { name: '747-400 翼梢小翼' }).waitFor()

  // Open Quadratic Plot in English and verify English FunctionPlot labels
  await page.getByRole('combobox', { name: 'Example topic' }).click()
  await page.getByRole('option', { name: 'Quadratic Plot' }).click()
  await page.locator('article').getByRole('slider', { name: 'Parameter a' }).waitFor()

  // Switch to Chinese via LocaleSwitch and verify UI + FunctionPlot labels update
  await page.getByRole('button', { name: 'Switch language' }).click()
  await page.getByRole('link', { name: '简体中文' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  await page.locator('article').getByRole('slider', { name: '系数 a' }).waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('imd-locale')), 'zh')
  assert.deepEqual(errors, [])
})

test('Element Plus Playground supports dark mode persistence, pure-preset FunctionPlot and live bilingual en/zh switching', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => requests.push(req.url()))

  await page.goto(base + '?element&example=quadratic')
  await page.getByRole('textbox', { name: 'Document source' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')

  // Dark mode toggle flips Element Plus theme vars and persists across reload
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  assert.notEqual(lightBg, darkBg)
  assert.equal(await page.evaluate(() => localStorage.getItem('imd-theme')), 'dark')

  await page.reload()
  await page.getByRole('textbox', { name: 'Document source' }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), darkBg)

  // Built-in FunctionPlot quadratic sample renders English labels and flips live to Chinese on toggle
  await page.locator('article').getByRole('slider', { name: 'Parameter a' }).waitFor()
  await page.getByRole('button', { name: 'Switch language' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  await page.locator('article').getByRole('slider', { name: '系数 a' }).waitFor()
  assert.match(page.url(), /lang=zh/)
  assert.equal(await page.evaluate(() => localStorage.getItem('imd-locale')), 'zh')

  // Header Docs link carries explicit ?lang=zh and preserves dark theme into docs
  const nav = page.getByRole('navigation', { name: '主导航' })
  assert.deepEqual(await nav.getByRole('link').allTextContents(), ['文档'])
  await nav.getByRole('link', { name: '文档', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: '快速上手' }).waitFor()
  assert.match(page.url(), /\?docs&lang=zh/)
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))

  // Element Plus Playground loads zero ECharts / Leaflet assets
  assert.doesNotMatch(requests.join('\n'), /echarts|leaflet/)
  assert.deepEqual(errors, [])
})
