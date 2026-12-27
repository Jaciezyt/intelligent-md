import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let browser: Browser
before(async () => {
  server = await createServer({ root: 'playground', logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  console.log('Chromium', browser.version())
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function checkValue(page: Page, value: number, count = 1, focus = 0) {
  // Verify real widgets and session output independently; never set their values here.
  await page.waitForFunction(({ value, count, focus }) => {
    const thumbs = [...document.querySelectorAll('[role=slider]')]
    const output = document.querySelector('#zoom')
    return output?.textContent === String(value) && output.getAttribute('data-type') === 'number'
      && thumbs.length === count && thumbs.every(t => t.getAttribute('aria-valuenow') === String(value))
      && (focus < 0 || document.activeElement === thumbs[focus])
  }, { value, count, focus }, { timeout: 5000 })
}

for (const format of ['mdx', 'mdc']) {
  test(format + ' layout: responsive columns, spacer, focus, swap and contract JSON', async t => {
    const page = await browser.newPage({ viewport: { width: 1024, height: 820 } })
    t.after(() => page.close())
    await page.goto(server.resolvedUrls!.local[0])
    await page.locator('#zoom[data-type="number"]').waitFor()
    await page.locator('#' + format).click()
    await page.locator('#layout').click()
    const layout = (name: string) => page.locator('[data-imd-component="' + name + '"]')
    await layout('Grid').waitFor()
    const positions = () => layout('Box').evaluateAll(boxes => boxes.map(b => {
      const { x, y } = b.getBoundingClientRect()
      return [x, y]
    }))
    const [left, right] = await positions()
    assert.ok(left[0] < right[0] && left[1] === right[1])
    assert.ok(await layout('Spacer').evaluate(el => el.clientWidth > 0))
    assert.equal(await page.locator('article hr').count(), 1)
    const raw = JSON.parse((await page.locator('#prompt').textContent())!)
    assert.equal(raw.format, format)
    assert.equal(raw.components[format === 'mdx' ? 'Grid' : 'grid'].props.columns.type, 'integer')
    assert.equal(await page.locator('#issues li').count(), 0)
    const thumb = page.getByRole('slider')
    await thumb.focus()
    await page.keyboard.press('ArrowRight')
    await checkValue(page, 9)
    const original = await thumb.elementHandle()
    await page.setViewportSize({ width: 360, height: 760 })
    const [first, second] = await positions()
    assert.ok(first[0] === second[0] && first[1] < second[1])
    assert.ok(await original!.evaluate(el => document.activeElement === el))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await page.keyboard.press('Alt+l')
    await layout('Slider').locator('.imd-thumb').waitFor()
    await checkValue(page, 9)
  })
  for (const first of ['element', 'reka']) {
    test(format + ' ' + first + ' U01/U02/S02: focus, swap, retry, stream and recovery', async t => {
      const page = await browser.newPage()
      t.after(() => page.close())
      page.setDefaultTimeout(8000)
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(server.resolvedUrls!.local[0])
      await page.locator('#zoom[data-type="number"]').waitFor()
      await page.locator('#' + format).click()
      if (first === 'reka') await page.locator('#library').click()
      const reader = page.locator('article')
      assert.equal(await reader.locator(':scope > h2').textContent(), '杭州一日游')
      const button = reader.getByRole('button', { name: '查看西湖' })
      assert.ok(await button.isDisabled())
      const original = await button.elementHandle()
      assert.match(await reader.innerText(), /杭州/)
      const sliders = reader.getByRole('slider')
      const implementation = (reka: boolean) => reka ? '.imd-thumb' : '.el-slider__button-wrapper'
      await checkValue(page, 8, 1, -1)
      await reader.locator(implementation(first === 'reka')).waitFor()
      // A library swap must not move focus from a host control to the document.
      const host = page.locator('#library')
      await host.focus()
      for (const reka of [first !== 'reka', first === 'reka']) {
        await page.keyboard.press('Alt+l')
        await reader.locator(implementation(reka)).waitFor()
        await checkValue(page, 8, 1, -1)
        assert.ok(await host.evaluate(el => document.activeElement === el))
      }
      await sliders.focus()
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 9)
      await page.keyboard.press('Alt+l')
      await reader.locator(implementation(first !== 'reka')).waitFor()
      await checkValue(page, 9)
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 10)
      assert.ok(await original!.evaluate(el => el.isConnected))
      assert.equal(await page.locator('#issues li').count(), 1)
      assert.match(await page.locator('#issues').textContent() ?? '', /UNAVAILABLE_COMPONENT/)

      await page.locator('#recovery').click()
      await checkValue(page, 8, 2, -1)
      const before = await sliders.elementHandles()
      const checkNeighbors = async () => {
        assert.deepEqual(await reader.locator(':scope > h2, :scope > h3').evaluateAll(nodes =>
          nodes.map(n => [n.tagName, n.textContent])), [['H2', '上午行程'], ['H3', '下午行程']])
        assert.match(await reader.innerText(), /上午散步。[\s\S]*途经断桥。[\s\S]*下午行程[\s\S]*游湖。/)
        for (const [index, thumb] of before.entries()) {
          assert.ok(await thumb.evaluate((el, i) => el === document.querySelectorAll('[role=slider]')[i], index))
        }
      }
      await checkNeighbors()
      await sliders.first().focus()
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 9, 2)
      await page.keyboard.press('Alt+e')
      const retry = reader.getByRole('button', { name: 'Retry' })
      await retry.waitFor()
      await checkValue(page, 9, 2)
      await checkNeighbors()
      const issues = () => page.locator('#issues li').evaluateAll(items => items.map(n => n.textContent?.split(' ')[0]))
      assert.deepEqual(await issues(), ['UNKNOWN_COMPONENT', 'INVALID_PROP', 'RENDER_FAILED'])
      assert.doesNotMatch(await reader.innerText(), /Simulated render failure/)
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 10, 2)
      await sliders.last().focus()
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 11, 2, 1)
      await retry.click()
      await reader.getByText('湖边休息', { exact: true }).waitFor()
      await checkNeighbors()
      assert.deepEqual(await issues(), ['UNKNOWN_COMPONENT', 'INVALID_PROP'])
      await sliders.last().press('ArrowRight')
      await checkValue(page, 12, 2, 1)
      await page.locator('#stream').click()
      await checkValue(page, 8, 1, -1)
      assert.equal(await page.locator('#counts').textContent(), '地图挂载 0 · 模拟查询 0')
      const thumb = await sliders.elementHandle()
      await sliders.focus()
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 9)
      assert.equal(await page.locator('#issues li').count(), 0)
      await page.keyboard.press('Alt+n')
      const map = reader.locator('#stream-map')
      await map.waitFor()
      assert.equal(await map.textContent(), '模拟地图：杭州 · 首次缩放 9 · 当前 9')
      const instance = await map.elementHandle()
      await checkValue(page, 9)
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 10)
      await page.keyboard.press('Alt+n')
      await button.waitFor()
      await page.keyboard.press('Alt+n')
      await page.waitForFunction(() => document.querySelector('article')?.textContent?.includes('缺失的结束标记'))
      assert.equal(await reader.locator('h2').count(), 1)
      await page.keyboard.press('Alt+n')
      await reader.getByRole('heading', { name: '下午行程' }).waitFor()
      assert.match(await reader.innerText(), /缺失的结束标记[\s\S]*下午行程[\s\S]*游湖。/)
      assert.deepEqual(await issues(), ['UNCLOSED_COMPONENT'])
      assert.equal(await page.locator('#counts').textContent(), '地图挂载 1 · 模拟查询 1')
      assert.ok(await instance!.evaluate(el => el === document.querySelector('#stream-map')))
      assert.equal(await map.textContent(), '模拟地图：杭州 · 首次缩放 9 · 当前 10')
      await checkValue(page, 10)
      assert.ok(await thumb!.evaluate(el => document.activeElement === el))
      await page.keyboard.press('ArrowRight')
      await checkValue(page, 11)
      assert.deepEqual(errors, [])
    })
  }
}

test('minimal custom slider accepts both formats without a UI kit, map or service', async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  const loaded: string[] = []
  page.on('request', request => loaded.push(request.url()))
  for (const query of ['?minimal', '?minimal&mdc']) {
    await page.goto(server.resolvedUrls!.local[0] + query)
    const slider = page.getByRole('slider', { name: '缩放' })
    assert.equal(await slider.inputValue(), '8')
    await slider.press('ArrowRight')
    assert.equal(await page.locator('output').innerText(), '9')
  }
  assert.doesNotMatch(loaded.join('\n'), /element-plus|reka-ui|leaflet|components\/src\/map/)
})
