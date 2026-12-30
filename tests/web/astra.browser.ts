import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { expressionSyntax } from '@intelligent-md/function-plot/contract'
import { example, samples, topics } from '../../playground/astra/examples.ts'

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
const editor = (page: Page) => page.getByRole('textbox', { name: '文档源码' })

async function checkPlots(page: Page, id: string) {
  const article = page.locator('article')
  if (id === 'quadratic') {
    const plot = article.getByRole('slider', { name: '取点横坐标' })
    const value = article.locator('.if-values output')
    assert.equal(await value.textContent(), '4')
    const curve = plot.locator('path')
    const initial = await curve.getAttribute('d')
    assert.match(initial!, /^M.+L/)
    await button(page, '增加').click()
    assert.equal(await value.textContent(), '5')
    const coefficient = article.getByRole('slider', { name: '系数 a' })
    assert.equal(await coefficient.getAttribute('aria-valuenow'), '1.25')
    await coefficient.press('Home')
    assert.equal(await value.textContent(), '-12')
    const input = article.getByRole('textbox', { name: '输入系数 a' })
    assert.equal(await input.inputValue(), '-3')
    await input.fill('-0.5')
    await input.press('Tab')
    assert.equal(await value.textContent(), '-2')
    assert.notEqual(await curve.getAttribute('d'), initial)
    await plot.press('ArrowRight')
    assert.equal(await plot.getAttribute('aria-valuenow'), '2.04')
    assert.equal(await value.textContent(), '-2.0808')
    await button(page, '复位').click()
    assert.equal(await input.inputValue(), '1')
    assert.equal(await value.textContent(), '4')
  }
  if (id === 'functions') {
    assert.equal(await article.locator('svg[role=slider] path').count(), 2)
    assert.deepEqual(await article.locator('.if-values output').allTextContents(), ['0', '1'])
    await article.locator('.if-values .katex').nth(1).waitFor()
  }
}

test('official site links to AstraFoundry Playground and retains format via query', async t => {
  const page = await browser.newPage({ locale: 'en-US' })
  t.after(() => page.close())
  const enEditor = page.getByRole('textbox', { name: 'Document source' })
  await page.goto(base)
  await page.getByRole('link', { name: 'Open AstraFoundry Demo' }).click()
  assert.equal(await enEditor.inputValue(), example(0, 'mdx'))
  await page.goto(base + '?astra&example=layout&mdc')
  assert.equal(await enEditor.inputValue(), example(samples.findIndex(([, , id]) => id === 'layout'), 'mdc'))
  await page.getByRole('combobox', { name: 'Example topic' }).click()
  await page.getByRole('option', { name: 'Reading Plan' }).click()
  assert.equal(await enEditor.inputValue(), example(0, 'mdc'))
})

test('AstraFoundry uses only its own controls and keeps separate edits across MDX, MDC and replay', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 820 } })
  t.after(() => page.close())
  const errors: string[] = []
  const loaded: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', request => loaded.push(request.url()))
  page.setDefaultTimeout(8000)
  await page.goto(base + '?astra')
  const article = page.locator('article')
  const source = editor(page)
  await article.getByRole('slider', { name: '阅读进度' }).press('ArrowRight')
  await article.getByText('66%').waitFor()
  await button(page, '标为读完').click()
  await article.getByText('100%').waitFor()
  const modified = example(0, 'mdx').replace('65', '38')
  await source.fill(modified)
  await article.getByText('38%').waitFor()
  await page.setViewportSize({ width: 375, height: 812 })
  for (const format of ['mdc', 'mdx'] as const) {
    await page.getByRole('radio', { name: format.toUpperCase() }).click()
    if (format === 'mdx') {
      await page.getByRole('combobox').click()
      await page.getByRole('option', { name: '阅读计划' }).click()
    }
    for (const [index, [label, , id]] of samples.entries()) {
      if (index) await button(page, '下一个示例').click()
      if (id === 'stream') {
        await button(page, '停止回放').click()
        await button(page, '重置').click()
      }
      const expected = index === 0 && format === 'mdx' ? modified : example(index, format)
      assert.equal(await source.inputValue(), expected, label)
      assert.equal(await page.locator('[role=alert], .imd-fallback').count(), id === 'recovery' ? 1 : 0, label)
      assert.ok(await article.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth), label)
      if (id === 'feedback') {
        const score = article.getByRole('textbox', { name: '整体评分' })
        await score.fill('')
        assert.equal(await page.getByRole('alert').count(), 0)
        await score.fill('3')
        const suggestions = article.getByRole('textbox', { name: '建议' })
        await suggestions.fill('建议增加夜间模式')
        await article.getByRole('switch').click()
        assert.equal(await suggestions.inputValue(), '建议增加夜间模式')
        assert.ok(await article.getByRole('switch').isChecked())
      }
      await checkPlots(page, id)
      if (id === 'aircraft') await article.getByRole('img', { name: '747-400 翼梢小翼' }).waitFor()
      if (id === 'terminal') await article.getByRole('img', { name: 'T3 分区图' }).waitFor()
      if (id === 'proof') await article.getByRole('img', { name: '黎曼猜想主题插画' }).waitFor()
      if (id === 'blog') {
        await article.getByRole('img', { name: '747-400 翼梢小翼' }).waitFor()
        const taskCheck = await article.locator('li[data-task-list-item]').first().evaluate(li => {
          const box = li.querySelector('p > [role="checkbox"].imd-astra-task-checkbox')
          const p = li.querySelector('p')
          if (!box || !p) return null
          const bRect = box.getBoundingClientRect()
          const pRect = p.getBoundingClientRect()
          return {
            checked: box.getAttribute('aria-checked'),
            listStyleType: getComputedStyle(li).listStyleType,
            sameLine: Math.abs(bRect.top - pRect.top) < 12 && bRect.height <= pRect.height
          }
        })
        assert.deepEqual(taskCheck, { checked: 'true', listStyleType: 'none', sameLine: true })
      }
      if (id === 'recovery') {
        await source.fill(expected.replace('120', '45'))
        assert.equal(await page.getByRole('alert').count(), 0)
      }
    }
  }
  await page.getByRole('combobox').click()
  await page.getByRole('option', { name: '阅读计划' }).click()
  assert.equal(await source.inputValue(), modified)
  await page.clock.install()
  await button(page, '流式回放').click()
  await page.clock.runFor(280)
  assert.ok(await article.locator('.stream-char').count())
  await page.clock.runFor(10000)
  await article.getByText('38%').waitFor()
  await button(page, '重置').click()
  assert.equal(await source.inputValue(), example(0, 'mdx'))
  assert.doesNotMatch(loaded.join('\n'), /examples\/ui|packages\/vue|element-plus|echarts|leaflet|kits\/(?!function-plot\/)|chat\/catalog|\/api\/chat$/)
  assert.deepEqual(errors, [])
})

test('AstraFoundry plots share the card surface and keep their series colors in both themes', async t => {
  const page = await browser.newPage({ locale: 'zh-CN' })
  t.after(() => page.close())
  await page.goto(base + '?astra&example=functions')
  const plot = page.locator('figure.imd-function')
  const palette = () => plot.evaluate(figure => {
    const svg = figure.querySelector('svg[role=slider]')!
    return {
      card: getComputedStyle(figure).backgroundColor,
      canvas: getComputedStyle(svg.parentElement!).backgroundColor,
      ticks: getComputedStyle(svg.querySelector('text')!).fill,
      curves: [...svg.querySelectorAll('path')].map(path => getComputedStyle(path).stroke),
      points: [...svg.querySelectorAll('circle')].map(point => getComputedStyle(point).fill),
      labels: [...figure.querySelectorAll('output')].map(label => getComputedStyle(label).color)
    }
  })
  const light = await palette()
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  const dark = await palette()
  assert.notEqual(light.card, dark.card)
  assert.notEqual(light.ticks, dark.ticks)
  assert.notDeepEqual(light.curves, dark.curves)
  for (const theme of [light, dark]) {
    assert.ok(theme.canvas === 'rgba(0, 0, 0, 0)' || theme.canvas === theme.card)
    assert.equal(new Set(theme.curves).size, 2)
    assert.deepEqual(theme.points, theme.curves)
    assert.deepEqual(theme.labels, theme.curves)
  }
})

test('AstraFoundry replays edited expressions and preserves the interactive curve after streaming', async t => {
  const page = await browser.newPage({ locale: 'zh-CN' })
  t.after(() => page.close())
  page.setDefaultTimeout(6000)
  await page.clock.install()
  await page.goto(base + '?astra&example=quadratic')
  const source = editor(page)
  const article = page.locator('article')
  const values = article.locator('.if-values output')
  const changed = (await source.inputValue()).replace('a*x^2', 'a*x^3').replaceAll('ax^2', 'ax^3')
  await source.fill(changed)
  assert.equal(await values.textContent(), '8')
  await button(page, '流式回放').click()
  await page.clock.runFor(1800)
  assert.ok(await article.locator('.imd-skel-plot').isVisible())
  await page.clock.runFor(8000)
  await button(page, '流式回放').waitFor()
  const plot = article.getByRole('slider', { name: '取点横坐标' })
  await plot.locator('path').waitFor()
  assert.equal(await values.textContent(), '8')
  await plot.click({ position: { x: 20, y: 100 } })
  assert.equal(await values.textContent(), '-64')
  await button(page, '复位').click()
  assert.equal(await values.textContent(), '8')
  assert.equal(await page.getByRole('alert').count(), 0)
})

test('AstraFoundry draws a parameterized graph in streamed MDC chat', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 375, height: 812 } })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  await page.goto(base + '?astra&chat&example=quadratic&mdc')
  const message = page.getByRole('textbox', { name: '消息' })
  assert.equal(await message.inputValue(), topics[4][1])
  await message.fill('用滑块画出二次函数图像')
  await message.press('Enter')
  const article = page.locator('article')
  await article.locator('svg[role=slider] path').waitFor()
  await button(page, '重新生成').waitFor()
  await article.getByRole('slider', { name: '系数 a' }).press('ArrowLeft')
  assert.equal(await article.locator('.if-values output').textContent(), '3')
  assert.equal(await page.getByRole('alert').count(), 0)
  assert.ok(await article.evaluate(el => el.scrollWidth === el.clientWidth))
})

test('AstraFoundry streams the requested MDC sample and cancels replay on mode change', async t => {
  const page = await browser.newPage({ locale: 'zh-CN' })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.clock.install()
  await page.goto(base + '?astra&example=feedback&mdc&stream')
  const source = editor(page)
  assert.equal(await source.inputValue(), example(2, 'mdc'))
  await button(page, '停止回放').waitFor()
  assert.equal(await source.isEditable(), false)
  await page.getByRole('radio', { name: '本地对话' }).click()
  await page.clock.runFor(9000)
  assert.equal(await page.locator('article').count(), 0)
  assert.equal(await page.getByRole('textbox', { name: '消息' }).inputValue(), topics[2][1])
  await page.getByRole('radio', { name: '示例编辑' }).click()
  await page.getByRole('switch').waitFor()
  assert.ok(await source.isEditable())
  assert.equal(await page.getByText('已停止回放').count(), 0)
})

test('AstraFoundry chat preserves previous controls and only sends the library schema and completed history', async t => {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 375, height: 812 } })
  t.after(() => page.close())
  page.setDefaultTimeout(12000)
  await page.goto(base + '?astra&chat&example=reading')
  const message = page.getByRole('textbox', { name: '消息' })
  assert.equal(await message.inputValue(), topics[0][1])
  await message.press('Enter')
  await button(page, '重新生成').waitFor()
  await page.getByRole('slider', { name: '阅读进度' }).press('ArrowRight')
  await page.getByRole('radio', { name: 'MDC' }).click()
  await button(page, '组件契约').click()
  const dialog = page.getByRole('dialog')
  const expected = JSON.parse(await dialog.locator('pre').innerText())
  assert.deepEqual(Object.keys(expected.components), [
    'alert', 'badge', 'box', 'button', 'card', 'checkbox', 'code-block', 'divider', 'function-plot', 'grid',
    'image', 'meter', 'number-field', 'progress-bar', 'row', 'select', 'set-value-button', 'slider', 'spacer',
    'stack', 'switch', 'text-field', 'toggle'
  ])
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await button(page, '体验反馈').click()
  await button(page, '发送').click()
  await button(page, '实际 Prompt').nth(1).click()
  await dialog.waitFor()
  const [system, ...history] = await dialog.locator('pre').allTextContents()
  expected.components['function-plot'].expressionSyntax = expressionSyntax
  assert.deepEqual(JSON.parse(system.split('\n').at(-1)!), expected)
  assert.match(system, /For graphs of y=f\(x\) use function-plot/)
  assert.doesNotMatch(system, /offline diagram|Element Plus|ECharts|media.resolve/)
  assert.deepEqual(history, [topics[0][1], '本地模拟 · 第 1 轮\n\n' + example(0, 'mdx'), topics[2][1]])
  await page.keyboard.press('Escape')
  await button(page, '停止生成').click()
  await page.getByText('已停止生成').waitFor()
  await page.getByText('66%').waitFor()
  await button(page, '重新生成').click()
  await page.getByRole('switch').waitFor()
  await button(page, '新对话').click()
  assert.equal(await page.locator('article').count(), 0)
  assert.equal(await message.inputValue(), '')
})
