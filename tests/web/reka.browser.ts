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

const tiles = 'https://tile.openstreetmap.org/**'

function mockTiles(page: Page) {
  return page.route(tiles, route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'
  }))
}

test('Reka UI editor renders headless primitives, built-in layouts, Leaflet map, FunctionPlot and live hot-swap', async t => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } })
  t.after(() => page.close())
  await mockTiles(page)
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => requests.push(r.url()))

  await page.goto(base + '?reka')
  const editor = page.getByRole('textbox', { name: '文档源码' })
  const article = page.locator('article')

  // Initial load should NOT load examples/ui, React, AstraFoundry, ECharts, or Element Plus.
  await article.locator('.imd-rk-slider-thumb').waitFor()
  assert.doesNotMatch(requests.join('\n'), /examples\/ui|packages\/react|astrafoundry|echarts|element-plus/)

  // Bind sync between Reka Slider and ProgressBar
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
  await article.locator('.imd-rk-slider-thumb').waitFor()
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
        await article.locator('.imd-map-marker').first().waitFor()
        assert.deepEqual(await article.locator('.imd-map-marker text').allTextContents(), ['断桥', '平湖秋月', '孤山'])
        assert.equal(await article.locator('.imd-map-route').count(), 1)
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
  await mockTiles(page)
  page.setDefaultTimeout(18000)
  await page.goto(base + '?reka&chat')
  const message = page.getByRole('textbox', { name: '消息' })
  await button(page, '杭州地图').click()
  assert.equal(await message.inputValue(), topics[1][1])
  await message.press('Enter')
  await page.locator('article .leaflet-tile-loaded').first().waitFor()
  await button(page, '重新生成').waitFor()
  await button(page, '实际 Prompt').click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const system = (await dialog.locator('pre').first().textContent())!
  assert.match(system, /Reka UI primitives/)
  const schema = JSON.parse(system.split('\n').at(-1)!)
  assert.ok(schema.components.ProgressBar && schema.components.Accordion && schema.components.Map && schema.components.FunctionPlot)
  assert.ok(schema.components.Grid && schema.components.Stack)
  assert.match(schema.context.map, /OpenStreetMap/)
  assert.equal(schema.components.Map.props.markers.items.fields.label.type, 'string')
  assert.equal(schema.components.Map.props.routes.items.fields.points.minLength, 2)
  assert.equal(await page.locator('article .imd-map-marker').count(), 3)
  assert.equal(await page.locator('article .imd-map-route').count(), 1)
  assert.doesNotMatch(system, /NumberField|VChartBar/)
  await button(page, '关闭').click()
  await button(page, '新对话').click()
  assert.equal(await page.locator('article').count(), 0)
})

test('Reka defaults to OpenStreetMap and keeps the viewport and actions when switching to the offline diagram', async t => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  t.after(() => page.close())
  await mockTiles(page)
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base + '?reka&example=map')
  const map = page.locator('.imd-map .leaflet-container')
  const chooser = page.getByRole('combobox', { name: '底图' })
  await map.locator('.leaflet-tile-loaded[src*="/12/"]').first().waitFor()
  assert.equal(await chooser.inputValue(), 'osm')
  const line = map.locator('.imd-map-route polyline').first()
  const start = await line.getAttribute('points')
  assert.equal(start?.split(' ').length, 5)
  await map.locator('.leaflet-control-zoom-in').click()
  await page.locator('.imd-rk-slider-thumb[aria-valuenow="13"]').waitFor()
  await map.locator('.leaflet-tile-loaded[src*="/13/"]').first().waitFor()
  assert.notEqual(await line.getAttribute('points'), start)
  assert.equal(await map.getByRole('link', { name: 'OpenStreetMap' }).getAttribute('href'), 'https://www.openstreetmap.org/copyright')
  await button(page, '定位西湖').click()
  await page.locator('.imd-map [role=status]').getByText('西湖').waitFor()
  const [lat, lng] = (await map.getAttribute('data-center'))!.split(',').map(Number)
  assert.ok(Math.abs(lat - 30.25) < 0.0001 && Math.abs(lng - 120.14) < 0.0001)
  const beforeSwitch = await line.getAttribute('points')
  await chooser.selectOption('offline')
  assert.equal(await line.getAttribute('points'), beforeSwitch)
  assert.equal(await map.getAttribute('data-center'), [lat, lng].join(','))
  assert.equal(await map.getByRole('link', { name: 'OpenStreetMap' }).count(), 0)
  assert.equal(await map.getAttribute('data-zoom'), '13')
  assert.equal(await map.locator('.leaflet-tile').count(), 0)
  await button(page, '查看全程').click()
  assert.notEqual(await map.getAttribute('data-zoom'), '13')
  await page.route(tiles, route => route.abort())
  await chooser.selectOption('osm')
  await page.getByText(/在线底图加载失败/).waitFor()
  await chooser.selectOption('offline')
  await page.getByText(/在线底图加载失败/).waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
})

test('model coordinates frame the route without place and keep overlay positions in sync with the viewport', async t => {
  const page = await browser.newPage({ viewport: { width: 1080, height: 820 } })
  t.after(() => page.close())
  await mockTiles(page)
  page.setDefaultTimeout(5000)
  await page.goto(base + '?reka&example=map')
  const points = [{ lat: 40, lng: -74 }, { lat: 40.5, lng: -74 }]
  const markers = points.map((point, i) => ({ ...point, label: 'POI ' + (i + 1) }))
  const routes = [{ points, color: 'orange' }]
  const editor = page.getByRole('textbox', { name: '文档源码' })
  await editor.fill('<Map markers={' + JSON.stringify(markers) + '} routes={' + JSON.stringify(routes) + '} />')
  const map = page.locator('.leaflet-container')
  const first = map.getByRole('img', { name: 'POI 1' })
  await first.waitFor()
  const line = map.locator('.imd-map-route polyline').last()
  const before = await line.getAttribute('points')
  const [lat, lng] = (await map.getAttribute('data-center'))!.split(',').map(Number)
  assert.ok(Math.abs(lat - 40.25) < 0.01 && Math.abs(lng + 74) < 0.01)
  const box = (await map.boundingBox())!
  for (const marker of markers) {
    const pin = (await map.getByRole('img', { name: marker.label }).boundingBox())!
    assert.ok(pin.x > box.x && pin.y > box.y && pin.x + pin.width < box.x + box.width && pin.y + pin.height < box.y + box.height)
  }
  await page.mouse.move(box.x + 90, box.y + 80)
  await page.mouse.down()
  await page.mouse.move(box.x + 140, box.y + 80, { steps: 8 })
  await page.mouse.up()
  assert.notEqual(await line.getAttribute('points'), before)
  const start = (await line.getAttribute('points'))!.split(' ')[0].replace(',', ' ')
  assert.equal(await first.getAttribute('transform'), 'translate(' + start + ')')
  await editor.fill('<Map />')
  await map.waitFor()
  assert.equal(await map.locator('.imd-map-drawing').count(), 0)
})
