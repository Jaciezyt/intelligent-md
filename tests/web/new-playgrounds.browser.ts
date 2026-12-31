import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let browser: Browser
before(async () => {
  server = await createServer({
    root: 'playground',
    mode: 'chat-fixture',
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 }
  })
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

test('landing page links to Ant Design, Nuxt UI, and Charts playgrounds without eager-loading them', async t => {
  const page = await browser.newPage({ locale: 'en-US' })
  t.after(() => page.close())
  page.setDefaultTimeout(10000)
  const urls: string[] = []
  page.on('request', req => urls.push(req.url()))
  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('link', { name: /Open Ant Design Demo/ }).waitFor()
  await page.getByRole('link', { name: /Open Nuxt UI Demo/ }).waitFor()
  await page.getByRole('link', { name: /Open Charts Cross-Engine Demo/ }).waitFor()
  assert.deepEqual(urls.filter(u => /antd|nuxt-ui|echarts|@tanstack\/charts|@ant-design\/charts/.test(u)), [])
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(desktopOverflow <= 1, `landing desktop overflow: ${desktopOverflow}`)
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(mobileOverflow <= 1, `landing mobile overflow: ${mobileOverflow}`)
})

test('?antd playground renders Ant Design v6 controls, Charts, FunctionPlot, dark mode, export and contract', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(server.resolvedUrls!.local[0] + '?antd&example=reading&lang=zh')
  const article = page.locator('article')
  await article.getByRole('slider', { name: '调整进度' }).waitFor()
  const toggle = article.getByRole('button', { name: '提醒开关' })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')

  // Switch to Ant Design Charts sample & verify 4 canvases mount cleanly.
  await page.getByRole('button', { name: '下一个示例' }).click()
  const cards = article.locator('.imd-antd-chart-card')
  await cards.nth(3).waitFor()
  for (let i = 0; i < 4; i++) {
    const canvas = cards.nth(i).locator('canvas').first()
    await canvas.waitFor()
    const box = await canvas.boundingBox()
    assert.ok(box && box.width > 120 && box.height > 120)
  }

  // Toggle dark theme & switch to MDC format.
  await page.getByRole('button', { name: '切换到深色主题' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  await page.getByText('MDC', { exact: true }).click()
  assert.match(await page.getByRole('textbox', { name: '文档源码' }).inputValue(), /::bar-chart/)

  // Open Contract drawer and Export Blog drawer.
  await page.getByRole('button', { name: '组件契约' }).click()
  await page.getByRole('dialog').getByText('"BarChart"').or(page.getByRole('dialog').getByText('"bar-chart"')).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '导出博客' }).click()
  await page.getByRole('dialog').getByText(/导出文件/).waitFor()
  assert.deepEqual(errors, [])
})

test('?nuxt-ui playground renders Nuxt UI v4 controls, TanStack UChart, dark mode, export and contract', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(server.resolvedUrls!.local[0] + '?nuxt-ui&example=reading&lang=zh')
  const article = page.locator('article')
  await article.getByRole('slider', { name: '调整进度' }).waitFor()
  // Confirm Nuxt UI Tailwind theme variables and button utilities are active.
  const nuxtTheme = await page.evaluate(() => {
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--ui-primary').trim()
    const btn = document.querySelector('header button')
    const radius = btn ? parseFloat(getComputedStyle(btn).borderRadius) : 0
    return { primary, radius, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  assert.ok(nuxtTheme.primary.length > 0 && nuxtTheme.radius > 0 && nuxtTheme.overflow <= 1)
  const toggle = article.getByRole('button', { name: '阅读提醒' })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')

  // Switch to TanStack Charts sample & verify 5 SVG charts render cleanly.
  await page.getByRole('button', { name: '下一个示例' }).click()
  const cards = article.locator('.imd-nuxt-chart-card')
  await cards.nth(4).waitFor()
  for (let i = 0; i < 5; i++) {
    const svg = cards.nth(i).locator('svg').first()
    await svg.waitFor()
    const box = await svg.boundingBox()
    assert.ok(box && box.width > 120 && box.height > 120)
  }

  // Toggle dark theme & MDC format & open Contract/Export drawers.
  await page.getByRole('button', { name: '切换到深色主题' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  await page.getByRole('button', { name: 'MDC', exact: true }).click()
  assert.match(await page.getByRole('textbox', { name: '文档源码' }).inputValue(), /::bar-chart/)
  await page.getByRole('button', { name: '组件契约' }).click()
  await page.getByRole('dialog').getByText('"bar-chart"').waitFor()
  await page.getByRole('button', { name: '关闭' }).click()
  await page.getByRole('button', { name: '导出博客' }).click()
  await page.getByRole('dialog').getByText(/导出文件/).waitFor()
  assert.deepEqual(errors, [])
})

test('?charts playground switches live across ECharts, Ant Design Charts, and TanStack Charts keeping edits', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(server.resolvedUrls!.local[0] + '?charts&lang=zh')
  const article = page.locator('article')
  await article.locator('.imd-el-chart-card svg').first().waitFor()
  assert.equal(await article.locator('.imd-el-chart-card').count(), 4)

  // Edit the source and verify it persists across all 3 engines.
  const editor = page.getByRole('textbox', { name: '文档源码' })
  const edited = (await editor.inputValue()).replace('季度流量（堆叠）', '自定义季度流量')
  await editor.fill(edited)
  await article.getByText('自定义季度流量', { exact: true }).waitFor()

  // Switch to Ant Design Charts.
  await page.getByRole('tab', { name: /Ant Design Charts/ }).click()
  await article.locator('.imd-antd-chart-card canvas').first().waitFor()
  await article.getByText('自定义季度流量', { exact: true }).waitFor()
  assert.equal(await editor.inputValue(), edited)

  // Switch to Nuxt UI TanStack Charts.
  await page.getByRole('tab', { name: /Nuxt UI/ }).click()
  await article.locator('.imd-nuxt-chart-card svg').first().waitFor()
  await article.getByText('自定义季度流量', { exact: true }).waitFor()
  assert.equal(await editor.inputValue(), edited)

  // Test stream replay skeleton & stop.
  await page.getByRole('button', { name: '流式回放' }).click()
  await page.getByRole('button', { name: '停止回放' }).waitFor()
  await page.getByRole('button', { name: '停止回放' }).click()
  assert.deepEqual(errors, [])
})
