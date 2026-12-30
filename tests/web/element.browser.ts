import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { example, samples, topics } from '../../playground/element/examples.ts'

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

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function choose(page: Page, label: string) {
  await page.locator('.samples .el-select').click()
  await page.getByRole('option', { name: label, exact: true }).click()
}

test('official site and cross-library header links navigate cleanly to Element Plus', async t => {
  const page = await browser.newPage({ locale: 'en-US' })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const base = server.resolvedUrls!.local[0]
  const source = page.getByRole('textbox', { name: 'Document source' })
  await page.goto(base)
  await page.getByRole('link', { name: 'Open Element Plus Demo' }).click()
  assert.equal(await source.inputValue(), example(0, 'mdx'))
  await page.goto(base + '?element&example=metrics&mdc')
  assert.equal(await source.inputValue(), example(samples.findIndex(([, , id]) => id === 'metrics'), 'mdc'))
})

test('Element Plus editor renders pure preset controls, retains edits and replays the edited document', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 820 } })
  t.after(() => page.close())
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => requests.push(req.url()))
  page.setDefaultTimeout(6000)
  await page.goto(server.resolvedUrls!.local[0] + '?element')
  const editor = page.getByRole('textbox', { name: '文档源码' })
  const article = page.locator('article')
  const slider = article.getByRole('slider', { name: '阅读进度' })
  await slider.press('ArrowRight')
  await article.getByText('66%').waitFor()
  const modified = example(0, 'mdx').replace('65', '38')
  await editor.fill(modified)
  await article.getByText('38%').waitFor()
  await page.setViewportSize({ width: 375, height: 780 })
  for (const format of ['MDC', 'MDX']) {
    await page.getByText(format, { exact: true }).click()
    const selectors = [
      '.el-slider', '.el-statistic', '.el-timeline-item', '.el-rate',
      '.el-statistic', 'img[alt="747-400 翼梢小翼"]', 'img[alt="T3 分区图"]', 'img[alt="黎曼猜想主题插画"]',
      'svg[role=slider] path', 'svg[role=slider] path',
      '.el-timeline-item', '.el-divider', '.el-slider', '.el-table'
    ]
    for (const [i, [label, , slug]] of samples.entries()) {
      if (i === 0) await choose(page, label)
      else await button(page, '下一个示例').click()
      if (slug === 'stream') {
        await button(page, '停止回放').click()
        await button(page, '重置').click()
      }
      await article.locator(selectors[i]).first().waitFor()
      const expected = i === 0 && format === 'MDX' ? modified : example(i, format === 'MDX' ? 'mdx' : 'mdc')
      assert.equal(await editor.inputValue(), expected, label)
      assert.equal(await page.locator('.preview > .el-alert, .imd-fallback').count(), slug === 'recovery' ? 1 : 0, label)
      assert.ok(await article.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth), label)
    }
  }
  await choose(page, '博客移植')
  await article.locator('.el-table').waitFor()
  await article.locator('.el-table strong').first().waitFor()
  await article.locator('.el-table code').first().waitFor()
  await article.locator('.el-divider').waitFor()
  await article.locator('.el-image').waitFor()
  await button(page, '导出博客').first().click()
  const exportDialog = page.getByRole('dialog', { name: '导出博客 MDX / MDC' })
  await exportDialog.waitFor()
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /title: 747 机型对比笔记/)
  await exportDialog.getByRole('combobox', { name: '导出格式' }).selectOption('mdc')
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /::card/)
  await exportDialog.getByRole('button', { name: '博客端接入代码' }).click()
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /@intelligent-md\/vue\/blog/)
  await page.keyboard.press('Escape')
  await choose(page, '阅读计划')
  assert.equal(await editor.inputValue(), modified)
  await page.clock.install()
  await button(page, '流式回放').click()
  await page.clock.runFor(200)
  assert.ok(await article.locator('.stream-char').count())
  await page.clock.runFor(10000)
  await article.getByText('38%').waitFor()
  await editor.fill('<ProgressBar value={140} />')
  await page.locator('.preview > .el-alert').first().waitFor()
  await button(page, '重置').click()
  assert.equal(await editor.inputValue(), example(0, 'mdx'))
  assert.ok(requests.every(url => !/examples\/ui|packages\/react|astrafoundry|echarts|leaflet|\/api\/chat$/.test(url)))
  assert.deepEqual(errors, [])
})

test('Element Plus chat exposes the per-turn prompt with actual history and a preset-only schema', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 375, height: 800 } })
  t.after(() => page.close())
  page.setDefaultTimeout(10000)
  await page.goto(server.resolvedUrls!.local[0] + '?element&chat')
  const message = page.getByRole('textbox', { name: '消息' })
  await button(page, '阅读计划').click()
  assert.equal(await message.inputValue(), topics[0][1])
  await message.press('Enter')
  await button(page, '重新生成').waitFor()
  await page.getByRole('slider', { name: '阅读进度' }).press('ArrowRight')
  await page.getByText('MDC', { exact: true }).click()
  await message.fill('项目周报')
  await button(page, '发送').click()
  await button(page, '实际 Prompt').nth(1).click()
  const dialog = page.getByRole('dialog', { name: '实际 Prompt' })
  await dialog.waitFor()
  assert.deepEqual(await dialog.locator('.el-tag').allTextContents(), ['system', 'user', 'assistant', 'user'])
  const [system, ...history] = await dialog.locator('pre').allTextContents()
  assert.deepEqual(history, [topics[0][1], '本地模拟 · 第 1 轮\n\n' + example(0, 'mdx'), '项目周报'])
  const schema = JSON.parse(system.split('\n').at(-1)!)
  assert.equal(schema.format, 'mdc')
  assert.ok(schema.components.slider && schema.components.image && schema.components.timeline && schema.components['progress-bar'])
  assert.equal(schema.components['v-chart-bar'], undefined)
  assert.equal(schema.components['v-chart-mean-value'], undefined)
  assert.equal(schema.components['el-map-slider'], undefined)
  assert.ok(schema.components['function-plot'].expressionSyntax.unary.includes('sin'))
  assert.equal(schema.components['code-block'], undefined)
  assert.doesNotMatch(system, /offline diagram|MeanValuePlot|media.resolve|\.jpg|VChart/)
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth))
  await page.keyboard.press('Escape')
  await button(page, '停止生成').click()
  await page.getByText('已停止生成').waitFor()
  await page.getByText('66%').waitFor()
  await button(page, '实际 Prompt').first().click()
  await dialog.waitFor()
  assert.match((await dialog.locator('pre').first().textContent())!, /ProgressBar/)
  await page.keyboard.press('Escape')
  await button(page, '新对话').click()
  assert.equal(await page.locator('article').count(), 0)
  assert.equal(await button(page, '实际 Prompt').count(), 0)
})

test('Element Plus rich topics use lightbox galleries and interactive FunctionPlot curves', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 820 } })
  t.after(() => page.close())
  page.setDefaultTimeout(6000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls!.local[0] + '?element&example=terminal')
  const article = page.locator('article')
  await article.getByAltText('T3 分区图').click()
  const photo = page.locator('.el-image-viewer__wrapper img:visible')
  await photo.waitFor()
  assert.match((await photo.getAttribute('src'))!, /plan\.jpg/)
  await page.keyboard.press('ArrowRight')
  await page.locator('.el-image-viewer__wrapper img[src$="aerial.jpg"]:visible').waitFor()
  await page.keyboard.press('Escape')

  await choose(page, '二次函数')
  const values = article.locator('.if-values output')
  assert.equal(await values.textContent(), '4')
  await article.getByRole('slider', { name: '系数 a' }).press('ArrowRight')
  await values.filter({ hasText: /^5$/ }).waitFor()
  await button(page, '复位').click()
  await values.filter({ hasText: /^4$/ }).waitFor()

  await choose(page, '函数对比')
  assert.equal(await article.locator('svg[role=slider] path').count(), 2)
  assert.deepEqual(await article.locator('.if-values output').allTextContents(), ['0', '1'])
  await article.locator('.if-values .katex').nth(1).waitFor()
  assert.deepEqual(errors, [])
})

test('MDC chat sends each preset topic and receives the matching Element Plus example', async t => {
  const page = await browser.newPage({ locale: 'zh-CN' })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  await page.goto(server.resolvedUrls!.local[0] + '?element&chat&mdc')
  const message = page.getByRole('textbox', { name: '消息' })
  for (const [name, prompt] of topics) {
    await button(page, name).click()
    assert.equal(await message.inputValue(), prompt)
  }
  await button(page, '发送').click()
  await page.locator('article .imd-function svg[role=slider] path').nth(1).waitFor()
  await button(page, 'MDC 原文').click()
  const source = await page.getByRole('dialog').locator('pre').textContent()
  assert.equal(source, '本地模拟 · 第 1 轮\n\n' + example(topics.length - 1, 'mdc'))
})

async function advanceUntil(page: Page, selector: string, maxSteps = 80) {
  const target = page.locator(selector).last()
  for (let i = 0; i < maxSteps; i++) {
    if (await target.count()) return target
    await page.clock.runFor(120)
  }
  await target.waitFor()
  return target
}

async function finishReplay(page: Page) {
  await page.clock.runFor(25000)
  await button(page, '流式回放').waitFor()
}

test('Element Plus streaming shows exact-size skeletons for plots and controls without leaking raw tags', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls!.local[0] + '?element')
  const article = page.locator('article')
  const heightOf = (selector: string) => article.locator(selector).last().evaluate(el => el.getBoundingClientRect().height)
  await page.clock.install()

  // FunctionPlot streaming skeleton resolves cleanly into an interactive SVG curve.
  await choose(page, '二次函数')
  await button(page, '流式回放').click()
  await advanceUntil(page, 'article .imd-skel-plot')
  assert.equal(await article.locator('.imd-fallback').count(), 0)
  await finishReplay(page)
  await article.locator('svg[role=slider] path').waitFor()

  // Reading plan: ProgressBar (126px circle) & Slider (32px) skeletons inside open Card; Checkbox never leaks raw tags.
  await choose(page, '博客移植')
  await article.locator('.el-table').waitFor()
  await article.locator('.el-divider').waitFor()
  await article.locator('.el-image').waitFor()
  await button(page, '导出博客').first().click()
  const exportDialog = page.getByRole('dialog', { name: '导出博客 MDX / MDC' })
  await exportDialog.waitFor()
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /title: 747 机型对比笔记/)
  await exportDialog.getByRole('combobox', { name: '导出格式' }).selectOption('mdc')
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /::card/)
  await exportDialog.getByRole('button', { name: '博客端接入代码' }).click()
  assert.match(await exportDialog.locator('pre').textContent() ?? '', /@intelligent-md\/vue\/blog/)
  await page.keyboard.press('Escape')
  await choose(page, '阅读计划')
  await button(page, '流式回放').click()
  await advanceUntil(page, 'article .imd-el-skel-circle')
  const progSkelH = await heightOf('.imd-el-skel-circle-wrap')
  await advanceUntil(page, 'article .imd-el-skel-track')
  const sliderSkelH = await heightOf('.imd-el-skel-row')
  await advanceUntil(page, 'article .imd-el-skel-checkbox')
  const checkSkelH = await heightOf('.imd-el-skel-checkbox')
  assert.doesNotMatch(await article.innerText(), /<Checkbox|<ProgressBar|<Slider/)
  await finishReplay(page)
  await article.locator('.el-progress--circle svg').waitFor()
  const progFinalH = await heightOf('.el-progress--circle')
  const sliderFinalH = await heightOf('.el-slider')
  const checkFinalH = await heightOf('.el-checkbox')
  assert.ok(Math.abs(progFinalH - progSkelH) <= 2, `ProgressBar circle jump: ${progSkelH} -> ${progFinalH}`)
  assert.ok(Math.abs(sliderFinalH - sliderSkelH) <= 2, `Slider jump: ${sliderSkelH} -> ${sliderFinalH}`)
  assert.ok(Math.abs(checkFinalH - checkSkelH) <= 2, `Checkbox jump: ${checkSkelH} -> ${checkFinalH}`)
  assert.deepEqual(errors, [])
})

test('Element Plus streaming shows exact-size skeletons for forms, images and statistics without layout flashes', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 860 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls!.local[0] + '?element')
  const article = page.locator('article')
  const heightOf = (selector: string) => article.locator(selector).last().evaluate(el => el.getBoundingClientRect().height)
  await page.clock.install()

  // Feedback controls match their skeleton heights inside ElCard.
  await choose(page, '体验反馈')
  await button(page, '流式回放').click()
  await advanceUntil(page, 'article .imd-el-skel-rate')
  const rateSkelH = await heightOf('.imd-el-skel-rate')
  await advanceUntil(page, 'article [data-imd-component=Select] .imd-el-skel-input')
  const selectSkelH = await heightOf('.imd-el-skel-input')
  await advanceUntil(page, 'article .imd-el-skel-textarea')
  const taSkelH = await heightOf('.imd-el-skel-textarea')
  await advanceUntil(page, 'article .imd-el-skel-switch')
  const swSkelH = await heightOf('.imd-el-skel-switch')
  await finishReplay(page)
  await article.locator('.el-switch').waitFor()
  assert.ok(Math.abs(await heightOf('.el-rate') - rateSkelH) <= 2)
  assert.ok(Math.abs(await heightOf('.el-select') - selectSkelH) <= 2)
  assert.ok(Math.abs(await heightOf('.el-textarea') - taSkelH) <= 4)
  assert.ok(Math.abs(await heightOf('.el-switch') - swSkelH) <= 2)

  // Aircraft gallery: Image skeleton (3:2) matches real Image height and never flashes skeletons on Grid/Stack.
  await choose(page, '飞机对比')
  await button(page, '流式回放').click()
  await advanceUntil(page, 'article [data-imd-component=Image][data-imd-pending] .el-image')
  assert.equal(await article.locator('[data-imd-component=Grid][data-imd-pending], [data-imd-component=Stack][data-imd-pending]').count(), 0)
  const imgSkelH = await article.locator('[data-imd-component=Image][data-imd-pending] .el-image').first().evaluate(el => el.getBoundingClientRect().height)
  await finishReplay(page)
  await article.locator('.el-image img').first().waitFor()
  const imgFinalH = await article.locator('.el-image').first().evaluate(el => el.getBoundingClientRect().height)
  assert.ok(Math.abs(imgFinalH - imgSkelH) <= 2, `Image jump: ${imgSkelH} -> ${imgFinalH}`)

  // Metrics: Statistic skeleton shows title & matches final Statistic height.
  await choose(page, '指标卡')
  await button(page, '流式回放').click()
  await advanceUntil(page, 'article [data-imd-component=Statistic][data-imd-pending] .el-statistic')
  const statSkelH = await article.locator('[data-imd-component=Statistic][data-imd-pending] .el-statistic').first().evaluate(el => el.getBoundingClientRect().height)
  await finishReplay(page)
  await article.locator('.el-statistic__number').first().waitFor()
  const statFinalH = await article.locator('.el-statistic').first().evaluate(el => el.getBoundingClientRect().height)
  assert.ok(Math.abs(statFinalH - statSkelH) <= 4, `Statistic jump: ${statSkelH} -> ${statFinalH}`)
  assert.deepEqual(errors, [])
})
