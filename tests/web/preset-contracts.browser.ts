import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { createTag } from '../../playground/tag.ts'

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

const options = [
  { label: '杭州', value: 'hz' },
  { label: '苏州', value: 'sz', disabled: true },
  { label: '上海', value: 'sh' },
  { label: '杭州（重复）', value: 'hz' }
]

for (const library of ['astra', 'element']) {
  for (const format of ['mdx', 'mdc'] as const) {
    test(library + ' ' + format + ' renders code fences and interactive function plots', async t => {
      const page = await browser.newPage({ locale: 'zh-CN', permissions: ['clipboard-read', 'clipboard-write'] })
      t.after(() => page.close())
      page.setDefaultTimeout(8000)
      const errors: string[] = []
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(server.resolvedUrls!.local[0] + '?' + library + '&' + format)
      const tag = createTag(format)
      const code = 'const n = 1\nconst message = "<em>text</em>"'
      await page.getByRole('textbox', { name: '文档源码' }).fill([
        'Inline `message`',
        '```ts title="app.ts" {2} wrap\n' + code + '\n```',
        ...(library === 'astra' ? [tag('CodeBlock', { code: 'plain sample', lang: 'text', meta: 'no-line-numbers' })] : []),
        library === 'astra' ? '![封面](/shared/media/aerial.jpg)' : '![封面](aerial)',
        tag('Image', { src: 'plan', alt: '平面图', fit: 'cover' }),
        tag('FunctionPlot', {
          xMin: -4,
          xMax: 4,
          cursor: 2,
          curves: [{ expression: 'a*x^2' }],
          parameters: [{ name: 'a', min: 0, max: 3, step: 0.25, value: 1 }]
        })
      ].join('\n\n'))
      const article = page.locator('article')
      assert.equal(await article.locator('p code').innerText(), 'message')
      const cover = article.getByRole('img', { name: '封面' })
      await cover.waitFor()
      assert.match(await cover.getAttribute('src') ?? '', /aerial\.jpg/)
      const plan = article.getByRole('img', { name: '平面图' })
      await plan.waitFor()
      assert.match(await plan.getAttribute('src') ?? '', /plan\.jpg/)
      assert.equal(await article.locator('code em').count(), 0)
      if (library === 'astra') {
        assert.equal(await plan.evaluate(el => getComputedStyle(el).objectFit), 'cover')
        const blocks = article.locator('.imd-astra-code-block')
        const fence = blocks.first()
        await fence.getByText('app.ts', { exact: true }).waitFor()
        await fence.locator('code span[style*="--agent-code-light"]').first().waitFor()
        assert.ok((await fence.getAttribute('class'))?.includes('imd-astra-code-wrap'))
        assert.deepEqual(await fence.locator('code > span > span:first-child').allTextContents(), ['1', '2'])
        assert.ok(!(await fence.locator('code > span').first().getAttribute('class'))?.includes('bg-blue-500'))
        assert.ok((await fence.locator('code > span').nth(1).getAttribute('class'))?.includes('bg-blue-500'))
        assert.equal(await blocks.nth(1).locator('code').textContent(), 'plain sample')
        await fence.getByRole('button', { name: '复制代码' }).click()
        await fence.getByRole('button', { name: '已复制' }).waitFor()
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code)
      } else {
        assert.equal(await article.locator('pre > code').textContent(), code)
        assert.equal(await article.getByRole('button', { name: '复制代码' }).count(), 0)
        assert.equal(await article.locator('.el-image img[alt="封面"]').count(), 1)
      }

      const plot = article.locator('.imd-function')
      const values = plot.locator('.if-values output')
      assert.equal(await values.innerText(), '4')
      await plot.getByRole('slider', { name: '系数 a' }).press('ArrowRight')
      await values.filter({ hasText: /^5$/ }).waitFor()
      assert.equal(await plot.getByLabel('输入系数 a').inputValue(), '1.25')
      await plot.getByRole('button', { name: '复位' }).click()
      await values.filter({ hasText: /^4$/ }).waitFor()
      assert.deepEqual(errors, [])
    })

    test(library + ' ' + format + ' Select displays labels, shares string values and respects disabled states', async t => {
      const page = await browser.newPage({ locale: 'zh-CN' })
      t.after(() => page.close())
      page.setDefaultTimeout(6000)
      const errors: string[] = []
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(server.resolvedUrls!.local[0] + '?' + library + '&' + format)
      const tag = createTag(format)
      await page.getByRole('textbox', { name: '文档源码' }).fill([
        tag('Select', { label: '城市', placeholder: '请选择', bind: 'city', options }),
        tag('TextField', { label: '城市代码', bind: 'city' }),
        tag('Select', { label: '目的地', value: 'sh', options, disabled: true })
      ].join('\n\n'))
      const article = page.locator('article')
      const city = article.getByRole('combobox', { name: '城市' })
      const code = article.getByRole('textbox', { name: '城市代码' })
      const display = article.locator('[data-imd-component="Select"]').first()
      await display.getByText('请选择').waitFor()
      assert.ok(await article.getByRole('combobox', { name: '目的地' }).isDisabled())
      await article.getByText('上海').waitFor()
      if (format === 'mdx') await display.getByText('请选择').click()
      else await city.press('Enter')
      assert.ok(await page.getByRole('option', { name: '苏州' }).isDisabled())
      assert.equal(await page.getByRole('option', { name: '杭州（重复）' }).count(), 0)
      await page.getByRole('option', { name: '杭州' }).click()
      await display.getByText('杭州').waitFor()
      assert.equal(await code.inputValue(), 'hz')
      await code.fill('sh')
      await display.getByText('上海').waitFor()
      await code.fill('unknown')
      await display.getByText('请选择').waitFor()
      assert.equal(await code.inputValue(), 'unknown')
      assert.deepEqual(errors, [])
    })
  }
}
