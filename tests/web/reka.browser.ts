import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { example, samples, topics } from '../../playground/reka/examples.ts'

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

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('Reka UI editor renders headless primitives, built-in layouts, Leaflet map, FunctionPlot and live hot-swap', async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => requests.push(r.url()))

  await page.goto(base + '?reka')
  const editor = page.getByRole('textbox', { name: '文档源码' })
  const article = page.locator('article')

  // Initial load should NOT load examples/ui, React, AstraFoundry, ECharts, or Element Plus.
  await article.locator('.rk-slider-thumb').waitFor()
  assert.doesNotMatch(requests.join('\n'), /examples\/ui|packages\/react|astrafoundry|echarts|element-plus/)

  // Bind sync between RekaSlider and RekaProgress
  const slider = article.getByRole('slider', { name: '阅读进度' })
  await slider.press('ArrowRight')
  await article.getByText('66%').waitFor()

  // Live hot-swap slider to Element Plus and back without losing shared state
  await button(page, '滑块：Reka UI ⇄ Element').click()
  await article.locator('.el-slider__button-wrapper').waitFor()
  await article.getByText('66%').waitFor()
  await article.getByRole('slider', { name: '阅读进度' }).press('ArrowRight')
  await article.getByText('67%').waitFor()
  await button(page, '滑块：Element Plus ⇄ Reka').click()
  await article.locator('.rk-slider-thumb').waitFor()
  await article.getByText('67%').waitFor()

  // Walk through every example in both MDC and MDX on mobile width
  await page.setViewportSize({ width: 375, height: 812 })
  for (const format of ['MDC', 'MDX'] as const) {
    await page.getByRole('tab', { name: format, exact: true }).click()
    for (const [i, [label, , slug]] of samples.entries()) {
      if (i === 0) {
        await page.getByRole('combobox', { name: '示例话题' }).click()
        await page.getByRole('option', { name: label, exact: true }).click()
      } else {
        await button(page, '下一个示例').click()
      }
      if (slug === 'stream') {
        await button(page, '停止回放').click()
        await button(page, '重置').click()
      }
      assert.equal(await editor.inputValue(), example(i, format === 'MDX' ? 'mdx' : 'mdc'), label)
      if (slug === 'map') {
        await article.locator('.leaflet-container').waitFor()
        await button(page, '定位西湖').click()
        await article.locator('.imd-map [role=status]').getByText('西湖').waitFor()
      }
      if (slug === 'quadratic') {
        await article.locator('svg[role=slider] path').waitFor()
        assert.equal(await article.locator('.if-values output').textContent(), '4')
      }
      if (slug === 'controls') {
        await article.getByRole('switch').waitFor()
      }
      if (slug === 'recovery') {
        assert.equal(await page.locator('.rk-preview > .rk-alert').count(), 1)
      } else {
        assert.equal(await page.locator('.rk-preview > .rk-alert, .imd-fallback').count(), 0, label)
      }
      assert.ok(await article.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth), label)
    }
  }
  assert.deepEqual(errors, [])
})

test('Reka UI chat streams with local fixture and exposes library-scoped prompt schema', async t => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  t.after(() => page.close())
  page.setDefaultTimeout(10000)
  await page.goto(base + '?reka&chat')
  const message = page.getByRole('textbox', { name: '消息' })
  await button(page, '杭州地图').click()
  assert.equal(await message.inputValue(), topics[1][1])
  await message.press('Enter')
  await page.locator('article .leaflet-container').waitFor()
  await button(page, '重新生成').waitFor()
  await button(page, '实际 Prompt').click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const system = (await dialog.locator('pre').first().textContent())!
  assert.match(system, /Reka UI primitives/)
  const schema = JSON.parse(system.split('\n').at(-1)!)
  assert.ok(schema.components.RekaProgress && schema.components.Map && schema.components.FunctionPlot)
  assert.ok(schema.components.Grid && schema.components.Stack)
  assert.doesNotMatch(system, /ElCard|AstraTextarea/)
  await button(page, '关闭').click()
  await button(page, '新对话').click()
  assert.equal(await page.locator('article').count(), 0)
})
