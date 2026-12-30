import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test, type TestContext } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let browser: Browser
before(async () => {
  server = await createServer({ root: 'tests/web/fixtures', logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function open(t: TestContext, params: string) {
  const page = await browser.newPage({ viewport: { width: 980, height: 860 } })
  const errors: string[] = []
  page.setDefaultTimeout(8500)
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.url().startsWith('http') && !request.url().startsWith(server.resolvedUrls!.local[0])) errors.push(request.url())
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(server.resolvedUrls!.local[0] + '?maps&' + params)
  await page.locator('#metrics').waitFor({ state: 'attached' })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = (name: string) => button(name).click()
  const select = (label: string, value: string) => page.getByLabel(label, { exact: true }).selectOption(value)
  const maps = page.locator('[aria-label="行程地图"]')
  const metrics = async () => JSON.parse((await page.locator('#metrics').textContent())!)
  async function expectCounts(expected: Record<string, number>) {
    await page.waitForFunction(values => {
      const actual = JSON.parse(document.querySelector('#metrics')!.textContent!)
      return Object.entries(values).every(([key, value]) => actual[key] === value)
    }, expected).catch(async () => assert.fail(JSON.stringify({ expected, actual: await metrics() })))
  }
  return { page, maps, first: maps.first(), button, click, select, metrics, expectCounts, slider: page.getByRole('slider') }
}

async function zoom(page: Page, value: number) {
  await page.waitForFunction(v => document.querySelector('[role=slider]')?.getAttribute('aria-valuenow') === String(v)
    && document.querySelector('#state')?.textContent?.startsWith('缩放 ' + v + ' '), value)
}
const cleared = { active: 0, handlers: 0, instances: 0, listeners: 0 }

for (const format of ['mdx', 'mdc']) {
  test(format + ' Leaflet A01/A03: stream, keyboard, zoom, swap, drag, routing, resize and teardown', async t => {
    const { page, maps, first, slider, click, button, expectCounts, metrics } = await open(t, format + '&leaflet&stream')
    await zoom(page, 8)
    await slider.focus()
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
    await zoom(page, 12)
    await click('单步')
    await expectCounts({ queries: 0, mounts: 0 })
    assert.equal(await maps.count(), 0)
    await click('单步')
    await expectCounts({ queries: 1, mounts: 1, pans: 1, active: 0 })
    assert.equal(await first.getAttribute('data-initial'), '12')
    const original = await first.elementHandle()
    await first.locator('.leaflet-control-zoom-in').click()
    await zoom(page, 13)
    await click('换库')
    await page.locator('.native-slider').waitFor()
    await zoom(page, 13)
    await click('单步')
    await expectCounts({ queries: 1, mounts: 1 })
    await click('单步')
    await expectCounts({ queries: 1, mounts: 2, handlers: 4 })
    assert.ok(await first.evaluate((el, old) => el === old, original!))
    assert.ok(await button('错误动作').isDisabled())
    assert.equal(await page.locator('article > h3').textContent(), '下午行程')
    await first.scrollIntoViewIfNeeded()
    const box = (await first.boundingBox())!
    const oldCenter = await first.getAttribute('data-center')
    await page.mouse.move(box.x + 120, box.y + 100)
    await page.mouse.down()
    await page.mouse.move(box.x + 230, box.y + 160, { steps: 10 })
    await page.mouse.up()
    assert.notEqual(await first.getAttribute('data-center'), oldCenter)
    const other = maps.nth(1)
    const second = await other.getAttribute('data-center')
    await click('查看西湖')
    await expectCounts({ queries: 2, pans: 2 })
    await zoom(page, 13)
    assert.equal(await other.getAttribute('data-center'), second)
    const lake = await first.getAttribute('data-center')
    await click('下午范围')
    assert.notEqual(await other.getAttribute('data-zoom'), '12')
    assert.equal(await first.getAttribute('data-center'), lake)
    await zoom(page, 13)
    await click('隐藏')
    await page.setViewportSize({ width: 375, height: 760 })
    await click('展开')
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('.leaflet-container')]
      .every(el => el.clientWidth > 0 && el.clientWidth === Number(el.dataset.width) && el.clientWidth < 375))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await expectCounts({ queries: 2, mounts: 2 })
    await click('关闭')
    await expectCounts({ ...cleared, destroyed: 2 })
    t.diagnostic(JSON.stringify(await metrics()))
    await click('重新打开')
    await expectCounts({ mounts: 0, queries: 0 })
    await zoom(page, 8)
  })

  test(format + ' simulated A02: timeout, retry, invalid result, empty result, ordering and disposal', async t => {
    const { page, first, slider, click, select, expectCounts, metrics } = await open(t, format)
    await expectCounts({ queries: 1, pans: 1, active: 0 })
    await slider.focus()
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
    await zoom(page, 13)
    const center = await first.getAttribute('data-center')
    await select('查询模式', 'timeout')
    await click('查看西湖')
    await page.getByText('定位超时').waitFor()
    await expectCounts({ queries: 2, pans: 1, active: 0 })
    assert.equal(await first.getAttribute('data-center'), center)
    await select('查询模式', 'normal')
    await click('重试定位')
    await expectCounts({ queries: 3, pans: 2, active: 0 })
    const lake = await first.getAttribute('data-center')
    assert.notEqual(lake, center)
    await zoom(page, 13)
    for (const [mode, message] of [['invalid', '定位失败'], ['empty', '未找到地点']]) {
      await select('查询模式', mode)
      await click('返回杭州')
      await page.getByText(message).waitFor()
      assert.equal(await first.getAttribute('data-center'), lake)
    }
    await select('查询模式', 'manual')
    await click('返回杭州')
    await click('查看西湖')
    await click('完成 #7')
    await click('完成 #6')
    await expectCounts({ queries: 7, pans: 3, settled: 7, active: 0 })
    assert.equal(await first.getAttribute('data-center'), lake)
    await click('返回杭州')
    await click('上午范围')
    await click('完成 #8')
    await expectCounts({ queries: 8, pans: 3, active: 0 })
    assert.equal(await first.getAttribute('data-center'), '30.5,120.5')
    await zoom(page, 7)
    await click('查看西湖')
    await expectCounts({ active: 1 })
    await click('关闭')
    await expectCounts({ ...cleared, cancelled: 4, settled: 9, destroyed: 2, pans: 3 })
    t.diagnostic(JSON.stringify(await metrics()))
  })

  test(format + ' A04: missing capabilities, failed mount, local retry and recovery', async t => {
    const { page, maps, button, click, select, expectCounts, slider } = await open(t, format + '&offline')
    await expectCounts({ mounts: 2, queries: 0 })
    for (const mode of ['offline', 'null']) {
      if (mode === 'null') {
        await select('能力', 'null')
        assert.equal(await maps.count(), 0)
        assert.ok((await page.locator('article').innerText()).includes('杭州'))
        assert.ok((await page.locator('article').innerText()).includes('地图不可用'))
        assert.equal(await page.locator('#debug button').allTextContents().then(v => v.filter(s => s === 'UNAVAILABLE_COMPONENT').length), 2)
      } else {
        assert.ok(await button('上午范围').isEnabled())
        await click('上午范围')
        await zoom(page, 7)
      }
      assert.ok(await button('查看西湖').isDisabled())
      assert.equal(await page.locator('article > h3').innerText(), '下午行程')
      await slider.press('ArrowRight')
      await zoom(page, mode === 'null' ? 9 : 8)
      await expectCounts({ queries: 0 })
    }
    await select('能力', 'fail')
    await expectCounts({ mounts: 1, queries: 0 })
    const sibling = await maps.nth(1).elementHandle()
    await click('重试地图')
    await expectCounts({ mounts: 2, destroyed: 0, queries: 1 })
    assert.ok(await maps.nth(1).evaluate((el, previous) => el === previous, sibling!))
    await select('样例', 'missing-end')
    assert.equal(await page.locator('article > h2').innerText(), '下午行程')
    await page.locator('#debug > summary').click()
    await click('UNCLOSED_COMPONENT')
    assert.match((await page.locator('mark').textContent())!, /[Cc]ard/)
  })
}

test('playback controls, diagnosis, export allowlist and a new document during a pending call', async t => {
  const { page, slider, click, select, expectCounts, first } = await open(t, 'stream')
  await click('播放')
  await click('暂停')
  await slider.press('ArrowRight')
  await zoom(page, 9)
  await click('结束')
  await expectCounts({ mounts: 0, queries: 0 })
  await select('分包', 'character')
  await click('单步')
  assert.match(await page.locator('#position').innerText(), /· 2 \//)
  await select('分包', 'seeded')
  const part = await page.locator('#position').innerText()
  await click('单步')
  await click('重置')
  assert.equal(await page.locator('#position').innerText(), part)
  await select('分包', 'once')
  await expectCounts({ mounts: 2, queries: 1, pans: 1 })
  await select('格式', 'mdc')
  await expectCounts({ mounts: 2, queries: 1, pans: 1 })
  await slider.press('ArrowRight')
  await zoom(page, 9)
  await page.locator('#debug > summary').click()
  const info = JSON.parse(await page.locator('#selection').innerText())
  assert.equal(info.name, 'Slider')
  assert.equal(info.bind, 'zoom')
  assert.equal(info.mounts, 1)
  assert.equal(info.value, 9)
  await select('查询模式', 'manual')
  await click('查看西湖')
  await expectCounts({ active: 1 })
  const downloaded = page.waitForEvent('download')
  await click('导出记录')
  const raw = await readFile(await (await downloaded).path(), 'utf8')
  const evidence = JSON.parse(raw)
  assert.deepEqual(Object.keys(evidence), ['sample', 'format', 'strategy', 'service', 'interactions', 'counts'])
  assert.equal(evidence.format, 'mdc')
  assert.equal(evidence.counts.active, 1)
  assert.doesNotMatch(raw, /杭州|西湖|::map|source|token/i)
  await select('查询模式', 'normal')
  await click('重置')
  await expectCounts({ active: 0, queries: 1, pans: 1, cancelled: 0 })
  assert.equal(await first.getAttribute('data-center'), '30.27,120.15')
  await zoom(page, 8)
})

const tiles = 'https://tile.openstreetmap.org/**'
const tilePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=', 'base64')

test('Leaflet switches OSM/offline preserving viewport, overlays and tile errors, and syncs model coordinates', async t => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  t.after(() => page.close())
  await page.route(tiles, route => route.fulfill({ status: 200, contentType: 'image/png', body: tilePng }))
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(server.resolvedUrls!.local[0] + '?maps&leaflet&osm&editor&zoom=12')
  const editor = page.getByRole('textbox', { name: '文档源码' })
  const route = [{ lat: 30.259, lng: 120.151 }, { lat: 30.253, lng: 120.145 }, { lat: 30.249, lng: 120.142 }, { lat: 30.244, lng: 120.140 }, { lat: 30.239, lng: 120.147 }]
  const bounds = { southWest: { lat: 30.23, lng: 120.13 }, northEast: { lat: 30.27, lng: 120.16 } }
  await editor.fill([
    '<Slider bind="zoom" min={0} max={18} />',
    `<Map id="m" bind="zoom" place="杭州" routes={${JSON.stringify([{ points: route }])}} />`,
    '<Button action="m.flyTo" args={{"place":"西湖"}}>定位西湖</Button>',
    `<Button action="m.fitBounds" args={${JSON.stringify(bounds)}}>查看全程</Button>`
  ].join('\n\n'))
  const map = page.locator('.imd-map .leaflet-container')
  const chooser = page.getByRole('combobox', { name: '底图' })
  await map.locator('.leaflet-tile-loaded[src*="/12/"]').first().waitFor()
  const line = map.locator('.imd-map-route polyline').first()
  const start = await line.getAttribute('points')
  assert.equal(start?.split(' ').length, 5)
  await map.locator('.leaflet-control-zoom-in').click()
  await zoom(page, 13)
  await map.locator('.leaflet-tile-loaded[src*="/13/"]').first().waitFor()
  assert.notEqual(await line.getAttribute('points'), start)
  assert.equal(await map.getByRole('link', { name: 'OpenStreetMap' }).getAttribute('href'), 'https://www.openstreetmap.org/copyright')
  await page.getByRole('button', { name: '定位西湖' }).click()
  await page.locator('.imd-map [role=status]').getByText('西湖').waitFor()
  const center = (await map.getAttribute('data-center'))!
  const [lat, lng] = center.split(',').map(Number)
  assert.ok(Math.abs(lat - 30.25) < 0.0001 && Math.abs(lng - 120.14) < 0.0001)
  const beforeSwitch = await line.getAttribute('points')
  await chooser.selectOption('offline')
  assert.equal(await line.getAttribute('points'), beforeSwitch)
  assert.equal(await map.getAttribute('data-center'), center)
  assert.equal(await map.getAttribute('data-zoom'), '13')
  assert.equal(await map.getByRole('link', { name: 'OpenStreetMap' }).count(), 0)
  assert.equal(await map.locator('.leaflet-tile').count(), 0)
  await page.getByRole('button', { name: '查看全程' }).click()
  assert.notEqual(await map.getAttribute('data-zoom'), '13')
  await page.route(tiles, route => route.abort())
  await chooser.selectOption('osm')
  await page.getByText(/在线底图加载失败/).waitFor()
  await chooser.selectOption('offline')
  await page.getByText(/在线底图加载失败/).waitFor({ state: 'hidden' })

  const points = [{ lat: 40, lng: -74 }, { lat: 40.5, lng: -74 }]
  const markers = points.map((point, i) => ({ ...point, label: 'POI ' + (i + 1) }))
  await editor.fill(`<Map markers={${JSON.stringify(markers)}} routes={${JSON.stringify([{ points, color: 'orange' }])}} />`)
  const firstPin = map.getByRole('img', { name: 'POI 1' })
  await firstPin.waitFor()
  const beforeDrag = await map.locator('.imd-map-route polyline').last().getAttribute('points')
  const [mlat, mlng] = (await map.getAttribute('data-center'))!.split(',').map(Number)
  assert.ok(Math.abs(mlat - 40.25) < 0.01 && Math.abs(mlng + 74) < 0.01)
  const box = (await map.boundingBox())!
  for (const marker of markers) {
    const pin = (await map.getByRole('img', { name: marker.label }).boundingBox())!
    assert.ok(pin.x > box.x && pin.y > box.y && pin.x + pin.width < box.x + box.width && pin.y + pin.height < box.y + box.height)
  }
  await page.mouse.move(box.x + 90, box.y + 80)
  await page.mouse.down()
  await page.mouse.move(box.x + 140, box.y + 80, { steps: 8 })
  await page.mouse.up()
  const afterDrag = (await map.locator('.imd-map-route polyline').last().getAttribute('points'))!
  assert.notEqual(afterDrag, beforeDrag)
  assert.equal(await firstPin.getAttribute('transform'), 'translate(' + afterDrag.split(' ')[0].replace(',', ' ') + ')')
  await editor.fill('<Map />')
  await map.waitFor()
  assert.equal(await map.locator('.imd-map-drawing').count(), 0)
  assert.deepEqual(errors, [])
})
