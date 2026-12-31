import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { chromium, type Browser, type Page } from 'playwright'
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
    optimizeDeps: { entries: ['presets.html'] },
    plugins: [vue(), ui({ router: false, dts: false, autoImport: false, components: false, colorMode: false })]
  })
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

const selectOptions = [
  { label: '杭州', value: 'hz' },
  { label: '苏州', value: 'sz', disabled: true },
  { label: '上海', value: 'sh' },
  { label: '杭州（重复）', value: 'hz' }
]

const libraries = ['ant-design', 'nuxt-ui'] as const

function buildShowcaseDoc(library: typeof libraries[number]) {
  const tag = createTag('mdc')
  const cardChildren = [
    tag('Alert', { title: '说明', tone: 'info' }, '共享 **进度**'),
    tag('Badge', { tone: 'success', variant: 'outline' }, '进行中'),
    tag('ProgressBar', { label: '进度', bind: 'n', value: 48 }),
    tag('Meter', { label: '用量', bind: 'n' }),
    tag('Slider', { label: '调整', bind: 'n', step: 2 }),
    tag('NumberField', { label: '微调', bind: 'n', step: 2 }),
    tag('NumberField', { label: '偏移', bind: 'offset', min: -10, max: 10, step: 0.1, value: 4.6 }),
    tag('Divider', {}),
    tag('TextField', { label: '备注', multiline: true, bind: 'note' }),
    tag('Select', { label: '城市', placeholder: '请选择', bind: 'city', options: selectOptions }),
    tag('TextField', { label: '城市代码', bind: 'city' }),
    tag('Select', { label: '目的地', value: 'sh', options: selectOptions, disabled: true }),
    tag('Switch', { bind: 'active' }, '开关'),
    tag('Checkbox', { bind: 'active' }, '启用'),
    tag('Toggle', { bind: 'active' }, '切换'),
    tag('Button', { variant: 'primary' }, '确认'),
    tag('Rate', { label: '评分', bind: 'stars', value: 3, showScore: true }),
    ...(library === 'ant-design'
      ? [tag('Statistic', { title: '吞吐量', value: 1280, suffix: 'req/s', tone: 'success' })]
      : [])
  ].join('\n\n')

  const timeline = tag('Timeline', {}, [
    tag('TimelineItem', { timestamp: '09:00', tone: 'success', hollow: true }, '准备就绪'),
    tag('TimelineItem', { timestamp: '09:30', tone: 'primary' }, '完成部署')
  ].join('\n\n'))

  return [
    tag('Card', { title: '测试' }, cardChildren),
    timeline,
    '- [x] 完成',
    '- [ ] 待办',
    '| 标题 | 数值 |\n| --- | ---: |\n| **名称** | `12` |'
  ].join('\n\n')
}

async function exerciseSelect(page: Page) {
  const article = page.locator('article')
  const city = article.getByRole('combobox', { name: '城市' })
  const code = article.getByRole('textbox', { name: '城市代码' })
  const selectBox = article.locator('[data-imd-component="Select"]').first()
  await selectBox.getByText('请选择').waitFor()
  assert.ok(await article.getByRole('combobox', { name: '目的地' }).isDisabled())
  await city.click()
  assert.ok(await page.getByRole('option', { name: '苏州' }).isDisabled())
  assert.equal(await page.getByRole('option', { name: '杭州（重复）' }).count(), 0)
  await page.getByRole('option', { name: '杭州' }).click()
  await selectBox.getByText('杭州').last().waitFor()
  assert.equal(await code.inputValue(), 'hz')
  await code.fill('sh')
  await selectBox.getByText('上海').last().waitFor()
  await code.fill('unknown')
  await selectBox.getByText('请选择').waitFor()
  assert.equal(await code.inputValue(), 'unknown')
}

async function exerciseBooleanControls(page: Page) {
  const article = page.locator('article')
  const toggle = article.getByRole('button', { name: '切换' })
  const checkbox = article.getByRole('checkbox', { name: '启用' })
  const sw = article.getByRole('switch', { name: '开关' })
  await toggle.click()
  assert.ok(await checkbox.isChecked())
  await checkbox.press('Space')
  assert.ok(!await sw.isChecked())
  await sw.press('Space')
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await article.getByRole('button', { name: '确认' }).click()
}

for (const library of libraries) {
  test(library + ' synchronizes controls, Select, optional extensions and rich Markdown in browser', async t => {
    const page = await browser.newPage({ locale: 'zh-CN' })
    t.after(() => page.close())
    page.setDefaultTimeout(8000)
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('console', msg => {
      if (msg.type() === 'error' || msg.type() === 'warning') errors.push(msg.text())
    })

    await page.goto(server.resolvedUrls!.local[0] + 'presets.html?preset=' + library + '&format=mdc')
    await page.getByRole('textbox', { name: '文档源码' }).fill(buildShowcaseDoc(library))

    const article = page.locator('article')
    const number = article.getByRole('spinbutton', { name: '微调' })
    await article.getByRole('slider', { name: '调整', exact: true }).press('ArrowRight')
    await article.getByRole('progressbar', { name: '进度' }).and(page.locator('[aria-valuenow="50"]')).waitFor()
    assert.equal(await number.inputValue(), '50')

    await number.fill('36')
    await number.press('Tab')
    await article.getByRole('meter', { name: '用量' }).and(page.locator('[aria-valuenow="36"]')).waitFor()

    const offset = article.getByRole('spinbutton', { name: '偏移' })
    await offset.focus()
    await offset.selectText()
    await offset.press('Backspace')
    assert.equal(await offset.inputValue(), '')
    await offset.pressSequentially('-2.5')
    await offset.press('Tab')
    await page.locator('#state').filter({ hasText: '-2.5' }).waitFor()

    await article.getByRole('textbox', { name: '备注' }).fill('一\n二')
    await exerciseSelect(page)
    await exerciseBooleanControls(page)

    const rate = article.locator('[data-imd-component="Rate"]')
    await rate.getByRole('radio').last().click()
    await rate.getByText('5', { exact: true }).waitFor()

    assert.equal(await article.locator('li[data-task-list-item]').count(), 2)
    assert.equal(await article.locator('td strong').textContent(), '名称')
    assert.equal(await article.locator('td code').textContent(), '12')
    assert.equal(await article.locator('td').last().evaluate(cell => getComputedStyle(cell).textAlign), 'right')
    assert.equal(await article.locator('[data-imd-component="TimelineItem"]').count(), 2)
    await article.getByText('准备就绪').waitFor()
    if (library === 'ant-design') await article.getByText('1,280').waitFor()

    const state = JSON.parse(await page.locator('#state').innerText())
    assert.deepEqual(state, { n: 36, offset: -2.5, note: '一\n二', city: 'unknown', active: true, stars: 5 })
    assert.deepEqual(errors, [])
  })

  test(library + ' renders FunctionPlot via private kit UI and shows streaming skeletons', async t => {
    const page = await browser.newPage({ locale: 'zh-CN' })
    t.after(() => page.close())
    page.setDefaultTimeout(8000)
    const errors: string[] = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('console', msg => {
      if (msg.type() === 'error' || msg.type() === 'warning') errors.push(msg.text())
    })

    await page.goto(server.resolvedUrls!.local[0] + 'presets.html?preset=' + library + '&format=mdx&excludeControls=1')
    const tag = createTag('mdx')
    await page.getByRole('textbox', { name: '文档源码' }).fill(tag('FunctionPlot', {
      xMin: -4,
      xMax: 4,
      cursor: 2,
      curves: [{ expression: 'a*x^2' }],
      parameters: [{ name: 'a', min: 0, max: 3, step: 0.25, value: 1 }]
    }))

    const plot = page.locator('article .imd-function')
    const output = plot.locator('.if-values output')
    await output.filter({ hasText: /^4$/ }).waitFor()
    await plot.getByRole('slider', { name: 'Parameter a' }).press('ArrowRight')
    await output.filter({ hasText: /^5$/ }).waitFor()
    assert.equal(await plot.getByRole('spinbutton', { name: 'Input a' }).inputValue(), '1.25')
    await plot.getByRole('button', { name: '复位' }).click()
    await output.filter({ hasText: /^4$/ }).waitFor()

    await page.getByRole('textbox', { name: '文档源码' }).fill('<Select label="城市" options={[{"label":"杭')
    await page.locator('#stream-open').click()
    await page.locator('[data-imd-pending] [role="status"]').waitFor()
    assert.deepEqual(errors, [])
  })
}
