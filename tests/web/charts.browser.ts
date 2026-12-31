import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { chromium, type Browser } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { createTag } from '../../playground/tag.ts'

let server: ViteDevServer
let browser: Browser
before(async () => {
  server = await createServer({
    root: 'tests/web/fixtures',
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
    resolve: { dedupe: ['@nuxt/ui', 'vue', 'react', 'react-dom'] },
    optimizeDeps: { entries: ['charts.html'] },
    plugins: [vue(), ui({ router: false, dts: false, autoImport: false, components: false, colorMode: false })]
  })
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

function buildPortableChartsDoc(format: 'mdx' | 'mdc') {
  const tag = createTag(format)
  const labels = ['Q1', 'Q2', 'Q3', 'Q4']
  const series = [
    { name: '桌面端', values: [120, 150, 180, 210] },
    { name: '移动端', values: [80, 110, 145, 190] }
  ]
  const slices = [
    { label: '自然搜索', value: 52 },
    { label: '社区推荐', value: 31 },
    { label: '直接访问', value: 17 }
  ]
  return [
    tag('BarChart', { title: '季度流量', unit: 'k', labels, series, stacked: true, height: 260 }),
    tag('LineChart', { title: '增长趋势', unit: 'k', labels, series, smooth: true, points: true, height: 260 }),
    tag('AreaChart', { title: '累计趋势', unit: 'k', labels, series, stacked: true, smooth: true, height: 260 }),
    tag('PieChart', { title: '流量占比', unit: '%', items: slices, donut: true, height: 260 }),
    tag('PieChart', { title: '渠道分布', items: slices, donut: false, height: 240 })
  ].join('\n\n')
}

const targets = [
  { id: 'element', card: '.imd-el-chart-card', graphic: 'svg', format: 'mdc' as const },
  { id: 'ant-design', card: '.imd-antd-chart-card', graphic: 'canvas', format: 'mdx' as const },
  { id: 'nuxt-ui', card: '.imd-nuxt-chart-card', graphic: 'svg', format: 'mdc' as const }
]

for (const target of targets) {
  test(target.id + ' charts preset renders Bar, Line, Area, Donut and Pie charts and streaming skeletons', async t => {
    const page = await browser.newPage({ viewport: { width: 960, height: 900 }, locale: 'zh-CN' })
    t.after(() => page.close())
    page.setDefaultTimeout(12000)
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.goto(`${server.resolvedUrls!.local[0]}charts.html?preset=${target.id}&format=${target.format}`)
    await page.getByRole('textbox', { name: '图表源码' }).fill(buildPortableChartsDoc(target.format))

    const article = page.locator('article')
    const cards = article.locator(target.card)
    await cards.nth(4).waitFor()
    assert.equal(await cards.count(), 5)
    for (const heading of ['季度流量', '增长趋势', '累计趋势', '流量占比', '渠道分布']) {
      await article.getByText(heading, { exact: true }).waitFor()
    }

    for (let i = 0; i < 5; i++) {
      const graphic = cards.nth(i).locator(target.graphic).first()
      await graphic.waitFor()
      const box = await graphic.boundingBox()
      assert.ok(box && box.width > 120 && box.height > 120, `${target.id} chart ${i} box: ${JSON.stringify(box)}`)
    }

    // Streaming open chart tag displays loading skeleton before required data arrives.
    const openChunk = target.format === 'mdx'
      ? '<BarChart title="流式加载" '
      : '::bar-chart{title="流式加载"'
    await page.getByRole('textbox', { name: '图表源码' }).fill(openChunk)
    await page.locator('#stream-open').click()
    await page.locator('[data-imd-pending] [role="status"]').waitFor()
    assert.deepEqual(errors, [])
  })
}
