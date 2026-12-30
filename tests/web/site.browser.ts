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

test('official landing site defaults to English on en-US browsers with live preview, cards, tabs, theme and SPA nav', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } })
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
  await page.getByRole('heading', { name: 'Turn Streaming Markdown into Interactive UI' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')

  // Live Hero auto-streams on load, renders interactive FunctionPlot + MDX/MDC switch + live editing + recovery preset
  const stage = page.locator('#live-demo')
  const editor = stage.getByRole('textbox', { name: 'Hero demo source' })
  await stage.getByText('Streaming…').waitFor()
  await stage.locator('svg[role=slider] path').waitFor()
  await stage.getByRole('button', { name: 'Increase' }).click()
  assert.equal(await stage.locator('.if-values output').textContent(), '5')

  await stage.getByRole('radio', { name: 'Shared State' }).click()
  await stage.getByRole('slider', { name: 'Reading Progress' }).press('ArrowRight')
  await stage.getByText('66%').waitFor()
  await stage.getByRole('button', { name: 'Mark Finished' }).click()
  await stage.getByText('100%').waitFor()

  await stage.getByRole('radio', { name: 'Blog Export' }).click()
  await stage.locator('.imd-astra-table-card table thead th').first().waitFor()
  await stage.getByRole('button', { name: 'Export Blog' }).click()
  const exportDrawer = page.getByRole('dialog', { name: 'Export Blog MDX / MDC' })
  await exportDrawer.waitFor()
  assert.match(await exportDrawer.locator('pre').textContent() ?? '', /title: Interactive Blog Post/)
  await page.keyboard.press('Escape')

  await stage.getByRole('radio', { name: 'Fault Isolation' }).click()
  await stage.getByRole('alert').waitFor()
  const raw = await editor.inputValue()
  await editor.fill(raw.replace('value={120}', 'value={45}'))
  assert.equal(await stage.getByRole('alert').count(), 0)

  await stage.getByRole('radio', { name: 'MDC' }).click()
  assert.match(await editor.inputValue(), /::slider/)

  // Header navigation keeps Docs and Playground, plus LocaleSwitch and GitHub links
  const topNav = page.getByRole('navigation', { name: 'Primary navigation' })
  assert.deepEqual(await topNav.getByRole('link').allTextContents(), ['Docs', 'Playground'])
  assert.equal(await topNav.getByRole('link', { name: 'Playground' }).getAttribute('href'), '?astra')
  assert.equal(await page.locator('header').getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/Jaciezyt/intelligent-md')
  assert.equal(await page.locator('footer').getByRole('link', { name: 'GitHub', exact: true }).getAttribute('href'), 'https://github.com/Jaciezyt/intelligent-md')
  assert.equal(await page.locator('footer').getByRole('link', { name: 'Jaciezyt/intelligent-md' }).count(), 0)
  assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'), '/og-image.png')

  // Quickstart tabs (official AstraFoundry CodeBlock with Shiki syntax highlighting)
  await page.locator('#quickstart .imd-astra-code-block span[style*="--agent-code-light"]').first().waitFor()
  await page.getByText('@intelligent-md/preset-astra').first().waitFor()
  await page.getByRole('tab', { name: 'Reka UI' }).click()
  await page.getByText('presetReka').first().waitFor()
  await page.getByRole('tab', { name: 'Element Plus' }).click()
  await page.getByText('presetElementPlus').first().waitFor()

  // Theme toggle
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  assert.ok(await page.evaluate(() => !document.documentElement.classList.contains('dark')))

  // Responsive mobile layout check
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))

  // Zero examples/ui, Vue, Element Plus, Reka UI, ECharts or Leaflet on landing
  assert.doesNotMatch(requests.join('\n'), /examples\/ui|packages\/vue|element-plus|reka-ui|echarts|leaflet/)
  assert.deepEqual(errors, [])

  // SPA navigation between landing, docs and AstraFoundry keeps the same document without full reload
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.evaluate(() => {
    (window as unknown as { __spa?: boolean }).__spa = true
  })
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Docs' }).click()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
  assert.equal(await page.evaluate(() => (window as unknown as { __spa?: boolean }).__spa), true)

  await page.getByRole('navigation', { name: 'Site switcher' }).getByRole('link', { name: 'AstraFoundry' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?astra/)
  assert.equal(await page.evaluate(() => (window as unknown as { __spa?: boolean }).__spa), true)

  await page.goBack()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
  await page.goBack()
  await page.getByRole('heading', { name: 'Turn Streaming Markdown into Interactive UI' }).waitFor()
  assert.equal(await page.evaluate(() => (window as unknown as { __spa?: boolean }).__spa), true)

  // Navigate to Vue UI library demos (isolated from Tailwind CSS via full document navigation)
  await page.getByRole('link', { name: 'Open Element Plus Demo' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?element/)

  await page.getByRole('link', { name: 'Reka UI' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?reka/)

  await page.getByRole('link', { name: 'AstraFoundry' }).click()
  await page.getByRole('textbox', { name: '文档源码' }).waitFor()
  assert.match(page.url(), /\?astra/)
})

test('landing site auto-detects zh-CN locale and supports LocaleSwitch persistence and ?lang= override', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  await page.goto(base)
  await page.getByRole('heading', { name: '让流式 Markdown 长出可交互的界面' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
  assert.deepEqual(
    await page.getByRole('navigation', { name: '主导航' }).getByRole('link').allTextContents(),
    ['文档', 'Playground']
  )

  // Hero stage in Chinese
  const stage = page.locator('#live-demo')
  await stage.getByRole('radio', { name: '博客移植' }).click()
  await stage.getByRole('button', { name: '导出博客' }).click()
  const exportDrawer = page.getByRole('dialog', { name: '导出博客 MDX / MDC' })
  await exportDrawer.waitFor()
  assert.match(await exportDrawer.locator('pre').textContent() ?? '', /title: 可交互博客文章/)
  await page.keyboard.press('Escape')

  // Mobile 375px overflow check in Chinese
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.setViewportSize({ width: 1280, height: 860 })

  // Switch language via AstraFoundry LocaleSwitch (SPA, persists in localStorage)
  await page.evaluate(() => {
    (window as unknown as { __spa?: boolean }).__spa = true
  })
  await page.getByRole('button', { name: '切换语言' }).click()
  await page.getByRole('link', { name: 'English' }).click()
  await page.getByRole('heading', { name: 'Turn Streaming Markdown into Interactive UI' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
  assert.equal(await page.evaluate(() => localStorage.getItem('imd-locale')), 'en')
  assert.equal(await page.evaluate(() => (window as unknown as { __spa?: boolean }).__spa), true)

  // Navigate to docs keeps English, then switch back to Chinese
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Docs' }).click()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
  await page.getByRole('button', { name: 'Switch language' }).click()
  await page.getByRole('link', { name: '简体中文' }).click()
  await page.getByRole('heading', { level: 1, name: '快速上手' }).waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('imd-locale')), 'zh')

  // Explicit ?lang=en query overrides stored zh preference
  await page.goto(base + '?lang=en')
  await page.getByRole('heading', { name: 'Turn Streaming Markdown into Interactive UI' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
})
