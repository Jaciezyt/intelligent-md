import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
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

const expectedDocsEn = [
  ['Getting Started', 'getting-started', 'Getting Started'],
  ['Overview (README)', 'overview', 'intelligent-md'],
  ['Playground & Chat', 'chat', 'Playground Landing Site & Multi-Turn Chat Debugging'],
  ['UI Presets', 'presets', 'UI Presets Guide (Presets)'],
  ['Components & UI Libraries', 'components', 'Component Registration, Contracts & UI Library Integration'],
  ['Compiler Extraction', 'compiler', 'Compile-Time Contract Extraction (Compiler)'],
  ['Layouts, Dialects & Routing', 'markdown', 'Built-in Layouts, Markdown Dialects & Element Routing'],
  ['Streaming & Fault Tolerance', 'streaming', 'Streaming Rendering, Preview & Fault Tolerance'],
  ['State, Actions & Services', 'actions-services', 'Shared State, Instance Actions, External Services & LLM Integration'],
  ['Blog Portability', 'blog-portability', 'Seamless Blog Portability Guide (MDX / MDC)'],
  ['Function Plot Kit', 'function-plot', 'Function Plot Kit (@intelligent-md/function-plot)'],
  ['Map Kit', 'map', 'Map Kit (@intelligent-md/map)'],
  ['API Reference', 'api', 'API Reference'],
  ['Compatibility Matrix', 'compatibility', 'Syntax Compatibility Matrix'],
  ['Samples & Fixtures', 'examples', 'Sample Inputs, Expected Trees, and Recovery Cases']
] as const

const expectedDocsZh = [
  ['快速上手', 'getting-started', '快速上手'],
  ['项目总览 (README)', 'overview', 'intelligent-md'],
  ['Playground 与对话', 'chat', 'Playground 官网与多轮对话联调'],
  ['UI 预设指南', 'presets', 'UI 预设指南（Presets）'],
  ['组件与 UI 库适配', 'components', '组件注册、契约与 UI 库适配'],
  ['编译期契约提取', 'compiler', '编译期契约提取（Compiler）'],
  ['布局、方言与路由', 'markdown', '内置布局、Markdown 方言与元素路由'],
  ['流式渲染与容错', 'streaming', '流式渲染、预览与容错'],
  ['状态、动作与服务', 'actions-services', '共享状态、实例动作、外部服务与大模型集成'],
  ['博客站无缝移植', 'blog-portability', '博客站无缝移植指南（MDX / MDC）'],
  ['函数图套件', 'function-plot', '函数图套件（@intelligent-md/function-plot）'],
  ['地图套件', 'map', '地图套件（@intelligent-md/map）'],
  ['API 参考', 'api', 'API 参考'],
  ['语法兼容表', 'compatibility', '语法兼容表'],
  ['样例与容错夹具', 'examples', '输入、期望树和容错样例']
] as const

async function verifySyntaxHighlighting(page: Page, darkLabel: string, lightLabel: string) {
  const wrapper = page.locator('article .imd-astra-code-block').first()
  const block = wrapper.locator('pre')
  const tokens = block.locator('span[style*="--agent-code-light"]')
  await tokens.first().waitFor()
  assert.equal(await wrapper.locator('> div:first-child > span.ml-auto').isVisible(), false)
  const colors = await tokens.evaluateAll(nodes => (
    new Set(nodes.map(node => getComputedStyle(node).color)).size
  ))
  assert.ok(colors >= 3, `expected >= 3 distinct token colors, got ${colors}`)
  const light = await tokens.first().evaluate(el => getComputedStyle(el).color)
  await page.getByRole('button', { name: darkLabel }).click()
  const dark = await tokens.first().evaluate(el => getComputedStyle(el).color)
  assert.notEqual(light, dark)
  await page.getByRole('button', { name: lightLabel }).click()
}

test('docs viewer renders all 12 English docs by default on en-US browsers with links, anchors, search and zero Vue overhead', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1360, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', req => requests.push(req.url()))

  // Navigate from official landing site to docs
  await page.goto(base)
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Docs' }).click()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
  assert.match(page.url(), /\?docs/)
  assert.equal(await page.locator('header').getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/Jaciezyt/intelligent-md')

  // Verify on-page TOC and Shiki syntax highlighting
  const toc = page.getByLabel('On this page')
  await toc.getByRole('link', { name: '1. Package Architecture & Selection' }).waitFor()
  await verifySyntaxHighlighting(page, 'Switch to dark theme', 'Switch to light theme')

  // Follow cross-doc link + anchor (getting-started -> COMPATIBILITY -> streaming#4-display-prop-recovery-recoverdisplayprops)
  await page.locator('article').getByRole('link', { name: 'COMPATIBILITY.md', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Syntax Compatibility Matrix' }).waitFor()
  await page.locator('article').getByRole('link', { name: 'display prop recovery', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Streaming Rendering, Preview & Fault Tolerance' }).waitFor()
  assert.match(decodeURIComponent(page.url()), /\?docs=streaming#4-display-prop-recovery-recoverdisplayprops/)
  const targetTop = await page.locator('[id="4-display-prop-recovery-recoverdisplayprops"]').evaluate(el => el.getBoundingClientRect().top)
  assert.ok(targetTop >= 0 && targetTop < 220, `expected target heading near viewport top, got ${targetTop}`)

  // Browser back returns to COMPATIBILITY.md, then back to getting-started
  await page.goBack()
  await page.getByRole('heading', { level: 1, name: 'Syntax Compatibility Matrix' }).waitFor()
  await page.goBack()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()

  // Walk through every English doc via sidebar and verify rendering & layout
  const sidebar = page.getByRole('navigation', { name: 'Documentation navigation' })
  for (const [label, slug, h1] of expectedDocsEn) {
    await sidebar.getByRole('link', { name: label, exact: true }).click()
    await page.getByRole('heading', { level: 1, name: h1 }).waitFor()
    assert.match(page.url(), new RegExp(`\\?docs=${slug}`))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), slug)
  }

  // Verify docs/en/examples/README.md opens inline example source preview drawer
  await page.locator('article').getByRole('link', { name: 'hangzhou.mdx', exact: true }).click()
  const exampleDrawer = page.getByRole('dialog', { name: 'hangzhou.mdx' })
  await exampleDrawer.waitFor()
  assert.match(await exampleDrawer.locator('pre').textContent() ?? '', /<Map/)
  await page.keyboard.press('Escape')
  await exampleDrawer.waitFor({ state: 'hidden' })

  // Verify docs/en/chat.md uses official AstraFoundry Table suite and renders <br> inside cells as real line breaks
  await sidebar.getByRole('link', { name: 'Playground & Chat', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Playground Landing Site & Multi-Turn Chat Debugging' }).waitFor()
  assert.ok(await page.locator('article .imd-astra-table-card table').count() >= 1)
  assert.ok(await page.locator('article tbody tr').first().evaluate(el => el.className.includes('group/row')))
  assert.doesNotMatch(await page.locator('article').innerText(), /<br\s*\/?>/i)
  assert.ok(await page.locator('article td br').count() >= 1)

  // Verify raw markdown preview drawer works
  await page.getByRole('button', { name: 'View source' }).click()
  const rawDrawer = page.getByRole('dialog', { name: 'Playground & Chat' })
  await rawDrawer.waitFor()
  assert.match(await rawDrawer.locator('pre').textContent() ?? '', /# Playground Landing Site & Multi-Turn Chat Debugging/)
  await page.keyboard.press('Escape')
  await rawDrawer.waitFor({ state: 'hidden' })

  // Full-text search modal jumps directly to matching English doc section
  await page.getByRole('button', { name: 'Search docs' }).click()
  const searchInput = page.getByRole('textbox', { name: 'Search documentation' })
  await searchInput.waitFor()
  await searchInput.fill('replaceComponents')
  await page.getByRole('option').first().waitFor()
  await searchInput.press('Enter')
  await page.getByRole('heading', { level: 1, name: 'Component Registration, Contracts & UI Library Integration' }).waitFor()
  assert.match(page.url(), /\?docs=components/)

  // Mobile layout & drawer navigation check
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  const mobileDrawer = page.getByRole('dialog', { name: 'Documentation' })
  await mobileDrawer.waitFor()
  await mobileDrawer.getByRole('link', { name: 'Compatibility Matrix', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Syntax Compatibility Matrix' }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))

  // Docs viewer must stay isolated from Vue / Element Plus / ECharts / Leaflet
  assert.doesNotMatch(requests.join('\n'), /packages\/vue|element-plus|echarts|leaflet/)
  assert.deepEqual(errors, [])
})

test('docs viewer auto-detects zh-CN locale, renders all 12 Chinese docs, and switches language inline via LocaleSwitch', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1360, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  await page.goto(base + '?docs')
  await page.getByRole('heading', { level: 1, name: '快速上手' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')

  // Cross-doc anchor jump in Chinese
  await page.locator('article').getByRole('link', { name: 'COMPATIBILITY.md', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: '语法兼容表' }).waitFor()
  await page.locator('article').getByRole('link', { name: '展示属性容错', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: '流式渲染、预览与容错' }).waitFor()
  assert.match(decodeURIComponent(page.url()), /\?docs=streaming#4-展示属性容错recoverdisplayprops/)

  // Walk through all 12 Chinese docs
  const sidebar = page.getByRole('navigation', { name: '文档目录' })
  for (const [label, slug, h1] of expectedDocsZh) {
    await sidebar.getByRole('link', { name: label, exact: true }).click()
    await page.getByRole('heading', { level: 1, name: h1 }).waitFor()
    assert.match(page.url(), new RegExp(`\\?docs=${slug}`))
  }

  // Verify LocaleSwitch keeps the current doc slug when switching from Chinese to English
  await sidebar.getByRole('link', { name: '流式渲染与容错', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: '流式渲染、预览与容错' }).waitFor()
  await page.getByRole('button', { name: '切换语言' }).click()
  await page.getByRole('link', { name: 'English' }).click()
  await page.getByRole('heading', { level: 1, name: 'Streaming Rendering, Preview & Fault Tolerance' }).waitFor()
  assert.match(page.url(), /\?docs=streaming&lang=en/)
})

test('hovering or round-tripping across SPA routes keeps desktop layout intact with zero stale DOM', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1360, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  await page.goto(base + '?docs')
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()

  // Hovering brand and Astra links prefetches site/astra chunks; desktop 3-column layout must stay intact
  await page.getByRole('link', { name: 'intelligent-md' }).hover()
  await page.getByRole('navigation', { name: 'Documentation navigation' }).getByRole('link', { name: 'AstraFoundry' }).hover()
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('aside')!).display), 'block')

  // Full SPA round-trip: ?docs -> / -> ?docs -> README, verifying desktop sidebar stays visible and zero stale DOM leaks
  await page.getByRole('link', { name: 'intelligent-md' }).click()
  await page.getByRole('heading', { level: 1, name: 'Turn Streaming Markdown into Interactive UI' }).waitFor()
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Docs' }).click()
  await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
  await page.getByRole('navigation', { name: 'Documentation navigation' }).getByRole('link', { name: 'Overview (README)', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'intelligent-md' }).waitFor()
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('aside')!).display), 'block')
  assert.equal(await page.evaluate(() => document.querySelector('main')!.children.length), 1)
  assert.equal(await page.evaluate(() => document.body.innerText.includes('<Reader source=')), false)
})

test('both UI library playgrounds expose a header link to docs', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 820 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  for (const query of ['?element', '?astra'] as const) {
    await page.goto(base + query)
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    const docsLink = nav.getByRole('link', { name: 'Docs', exact: true })
    await docsLink.waitFor()
    assert.deepEqual(await nav.getByRole('link').allTextContents(), ['Docs'])
    await docsLink.click()
    await page.getByRole('heading', { level: 1, name: 'Getting Started' }).waitFor()
    assert.match(page.url(), /\?docs/, query)
  }
})

test('docs viewer renders interactive live sandboxes and callout dialects across core guides', async t => {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1360, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)

  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  // Getting Started: Alert callouts + live MDX & MDC interactive demos
  await page.goto(base + '?docs=getting-started')
  await page.locator('[data-callout="note"]').first().waitFor()
  await page.locator('[data-callout="tip"]').first().waitFor()
  const mdxDemo = page.locator('.docs-live-demo[data-live-format="mdx"]').first()
  await mdxDemo.getByRole('button', { name: 'Set Max' }).click()
  await mdxDemo.getByText('100%').waitFor()
  const mdcDemo = page.locator('.docs-live-demo[data-live-format="mdc"]').first()
  await mdcDemo.getByRole('button', { name: 'Set Max' }).click()
  await mdcDemo.getByText('100%').waitFor()

  // Streaming: inline fault isolation live demo clears alert when edited in Code drawer
  const sidebar = page.getByRole('navigation', { name: 'Documentation navigation' })
  await sidebar.getByRole('link', { name: 'Streaming & Fault Tolerance', exact: true }).click()
  const faultDemo = page.locator('.docs-live-demo').nth(1)
  await faultDemo.getByRole('alert').waitFor()
  await faultDemo.getByRole('button', { name: 'Code' }).click()
  const editor = faultDemo.locator('textarea')
  const raw = await editor.inputValue()
  await editor.fill(raw.replace('value={120}', 'value={45}'))
  assert.equal(await faultDemo.getByRole('alert').count(), 0)

  // Actions & Services: real instance action dispatch + collapsible Obsidian callout (> [!TIP]-)
  await sidebar.getByRole('link', { name: 'State, Actions & Services', exact: true }).click()
  const actionDemo = page.locator('.docs-live-demo').nth(1)
  await actionDemo.getByRole('button', { name: 'Focus West Lake' }).click()
  await actionDemo.getByRole('button', { name: 'Save Itinerary' }).click()
  await actionDemo.getByText('Focus West Lake').nth(1).waitFor()
  await actionDemo.getByText('Save Itinerary').nth(1).waitFor()
  const foldableToggle = page.locator('[data-callout="tip"] button.docs-callout-toggle')
  assert.equal(await foldableToggle.getAttribute('aria-expanded'), 'false')
  await foldableToggle.click()
  assert.equal(await foldableToggle.getAttribute('aria-expanded'), 'true')

  // Layouts, Dialects & Routing: live layout demo + rendered callouts, kbd and mark
  await sidebar.getByRole('link', { name: 'Layouts, Dialects & Routing', exact: true }).click()
  await page.locator('.docs-live-demo').first().waitFor()
  await page.locator('article kbd, article [data-callout]').first().waitFor()
  await page.locator('article mark.docs-mark').first().waitFor()

  // UI Presets: shared bind between Slider (default step=1) and NumberField (step=5) aligns cleanly with zero errors
  await sidebar.getByRole('link', { name: 'UI Presets', exact: true }).click()
  const presetDemo = page.locator('.docs-live-demo').first()
  const sliderInput = presetDemo.locator('input[type="range"], [role="slider"]').first()
  await sliderInput.waitFor()
  await sliderInput.focus()
  await page.keyboard.press('ArrowLeft')
  await presetDemo.getByText('75%').waitFor()
  const numInput = presetDemo.locator('[data-imd-component="NumberField"] input').first()
  await numInput.fill('52')
  await numInput.blur()
  await presetDemo.getByText('50%').waitFor()
  // Zero danger/diagnostic alerts (no INVALID_EVENT)
  assert.equal(await presetDemo.getByRole('alert').count(), 0)
  assert.equal(await presetDemo.getByText('INVALID_EVENT').count(), 0)

  // Function Plot Kit: live FunctionPlot SVG renders and reacts to parameter button clicks
  await sidebar.getByRole('link', { name: 'Function Plot Kit', exact: true }).click()
  const plotDemo = page.locator('.docs-live-demo').first()
  await plotDemo.locator('svg[role=slider] path').waitFor()
  await plotDemo.getByRole('button', { name: 'Increase' }).first().click()
  assert.equal(await plotDemo.locator('.if-values output').textContent(), '5')

  assert.deepEqual(errors, [])
})
