import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from '@intelligent-md/parser'
import { createIntelligentMD } from '@intelligent-md/runtime'

const runtime = createIntelligentMD({ components: { Card: {}, Slider: {}, Button: {} } })
const read = (name: string) => readFileSync(new URL('../docs/examples/' + name, import.meta.url), 'utf8')

test('frontmatter streams silently until closed and preserves exact UTF-16 ranges', () => {
  const fm = '---\ntitle: 杭州游记\ndate: 2026-12-29\ntags:\n  - travel\n  - mdx\ndraft: false\n---\n\n'
  const body = '## 第一站\n\n<Slider bind="zoom" min={0} max={18} />'
  const full = fm + body

  for (let i = 1; i < fm.length - 1; i++) {
    const partial = parse({ source: full.slice(0, i), format: 'mdx', catalog: runtime.contracts, final: false })
    assert.deepEqual(partial.diagnostics, [], `prefix ${i}`)
    if (i < fm.indexOf('---\n', 4) + 3) {
      assert.equal(partial.tree.frontmatter, undefined)
      assert.deepEqual(partial.tree.children, [])
      assert.equal(partial.pending.length, 1)
    }
  }

  const done = parse({ source: full, format: 'mdx', catalog: runtime.contracts, final: true })
  assert.deepEqual(done.diagnostics, [])
  assert.deepEqual(done.pending, [])
  assert.deepEqual(done.tree.frontmatter, {
    title: '杭州游记',
    date: '2026-12-29',
    tags: ['travel', 'mdx'],
    draft: false
  })
  const fmRange = done.ranges.get('root.frontmatter')!
  assert.equal(full.slice(fmRange.start, fmRange.end), fm.slice(0, -1))
  const sliderRange = done.ranges.get('root.children[1].props.min')!
  assert.equal(full.slice(sliderRange.start, sliderRange.end), 'min={0}')
})

test('leading thematic break, unclosed frontmatter, invalid YAML and pending limit degrade safely', () => {
  const hr = parse({ source: '---\n\n正文内容', format: 'mdx', catalog: runtime.contracts, final: true })
  assert.equal(hr.tree.frontmatter, undefined)
  assert.deepEqual(hr.diagnostics, [])
  assert.equal(hr.tree.children[0].type, 'thematicBreak')

  const unclosed = parse({ source: '---\ntitle: 未闭合', format: 'mdx', catalog: runtime.contracts, final: true })
  assert.equal(unclosed.tree.frontmatter, undefined)
  assert.ok(unclosed.tree.children.length > 0)

  const invalid = parse({ source: '---\n- just-an-array\n---\n\n正文', format: 'mdx', catalog: runtime.contracts, final: true })
  assert.equal(invalid.tree.frontmatter, undefined)
  assert.equal(invalid.diagnostics[0].code, 'INVALID_FRONTMATTER')

  const limited = parse({
    source: '---\ntitle: very long frontmatter value',
    format: 'mdx',
    catalog: runtime.contracts,
    final: false,
    limits: { maxPendingLength: 10 }
  })
  assert.equal(limited.diagnostics[0].code, 'PENDING_LIMIT')
})

test('parses images, safe URL checks, GFM tables, strikethrough and task lists', () => {
  const source = [
    '![西湖](https://example.com/westlake.jpg "断桥") ![bad](javascript:alert(1))',
    '',
    '~~旧价格~~ **新价格**',
    '',
    '- [x] 断桥残雪',
    '- [ ] 曲院风荷',
    '',
    '| 景点 | 距离 | 推荐 |',
    '| :--- | :---: | ---: |',
    '| 断桥 | 2.4km | **高** |',
    '| 孤山 | 1.6km | ~~低~~ 高 |'
  ].join('\n')

  const { tree, diagnostics } = parse({ source, format: 'mdx', catalog: runtime.contracts, final: true })
  assert.deepEqual(diagnostics.map(d => d.code), ['UNSAFE_LINK'])
  const [imgPara, delPara, tasks, table] = tree.children
  assert.ok(imgPara.type === 'paragraph')
  assert.deepEqual(imgPara.children[0], {
    type: 'image',
    url: 'https://example.com/westlake.jpg',
    alt: '西湖',
    title: '断桥'
  })
  assert.equal(imgPara.children[2].type, 'text')
  assert.ok(delPara.type === 'paragraph' && delPara.children[0].type === 'delete')
  assert.ok(tasks.type === 'list')
  assert.equal(tasks.children[0].type === 'listItem' && tasks.children[0].checked, true)
  assert.equal(tasks.children[1].type === 'listItem' && tasks.children[1].checked, false)
  assert.ok(table.type === 'table')
  assert.deepEqual(table.align, ['left', 'center', 'right'])
  assert.equal(table.children.length, 3)
})

test('MDC accepts standard @nuxtjs/mdc outer-more-colons nesting and produces identical tree to MDX', () => {
  const standardMdc = [
    ':::::stack{gap="lg"}',
    ':::row{align="center" gap="sm"}',
    '## 西湖漫游',
    '::spacer',
    '::',
    '**半日行程**',
    ':::',
    '::divider',
    '::',
    '::::grid{:columns="2" gap="md"}',
    ':::box{padding="md"}',
    '::stack{gap="sm"}',
    '### 上午 · 断桥',
    '沿白堤向西，步行至孤山。',
    '**约 2.4 km**',
    '::',
    ':::',
    ':::box{padding="md"}',
    '::stack{gap="sm"}',
    '### 午后 · 曲院风荷',
    '从岳湖出发，沿湖看荷花。',
    '**约 1.6 km**',
    '::',
    ':::',
    '::::',
    ':::stack{gap="sm"}',
    '**地图缩放**',
    '::slider{bind="zoom" label="地图缩放" :min="0" :max="18"}',
    '::',
    ':::',
    ':::::'
  ].join('\n')

  const mdxTree = parse({ source: read('layout.mdx'), format: 'mdx', catalog: runtime.contracts, final: true }).tree
  const legacyTree = parse({ source: read('layout.mdc'), format: 'mdc', catalog: runtime.contracts, final: true }).tree
  const standard = parse({ source: standardMdc, format: 'mdc', catalog: runtime.contracts, final: true })
  assert.deepEqual(standard.diagnostics, [])
  assert.deepEqual(standard.tree, mdxTree)
  assert.deepEqual(standard.tree, legacyTree)

  const sameLevel = parse({ source: '::card\n::slider\n::\n::', format: 'mdc', catalog: runtime.contracts, final: true })
  assert.ok(sameLevel.diagnostics.some(d => d.code === 'INVALID_NESTING'))
})

test('image URLs with $ never withhold streaming inline math, and images switch/resolver governs Markdown images', () => {
  const streamingImg = parse({
    source: '看 ![图](https://a.com/$100) 后文',
    format: 'mdx',
    catalog: runtime.contracts,
    final: false
  })
  assert.deepEqual(streamingImg.pending, [])
  assert.equal(streamingImg.tree.children[0].type, 'paragraph')
  assert.equal(streamingImg.tree.children[0].children[1].type, 'image')

  const disabled = parse({
    source: '![封面](https://example.com/a.png)',
    format: 'mdx',
    catalog: runtime.contracts,
    final: true,
    images: false
  })
  assert.deepEqual(disabled.diagnostics.map(d => d.code), ['IMAGE_BLOCKED'])
  assert.equal(disabled.tree.children[0].type === 'paragraph' && disabled.tree.children[0].children[0].type, 'text')

  const hosted = createIntelligentMD({
    images(url) {
      if (url === 'cover') return '/assets/cover.jpg'
      if (url === 'evil-rewrite') return 'javascript:alert(1)'
      if (url === 'boom') throw new Error('resolver failed')
      if (url.startsWith('https://cdn.example.com/')) return true
      return false
    }
  })

  const session = hosted.open({ documentId: 'img-policy', format: 'mdx' })
  session.append([
    '![本地](cover "封面")',
    '![白名单](https://cdn.example.com/ok.png)',
    '![拦截](https://other.example.com/x.png)',
    '![危险改写](evil-rewrite)',
    '![异常](boom)'
  ].join('\n\n'))
  session.finish()
  const { tree, diagnostics } = session.getSnapshot()
  assert.deepEqual(diagnostics.map(d => d.code), ['IMAGE_BLOCKED', 'UNSAFE_LINK', 'IMAGE_BLOCKED'])
  const [p0, p1, p2, p3, p4] = tree.children
  assert.ok(p0.type === 'paragraph' && p0.children[0].type === 'image' && p0.children[0].url === '/assets/cover.jpg')
  assert.ok(p1.type === 'paragraph' && p1.children[0].type === 'image' && p1.children[0].url === 'https://cdn.example.com/ok.png')
  assert.ok(p2.type === 'paragraph' && p2.children[0].type === 'text')
  assert.ok(p3.type === 'paragraph' && p3.children[0].type === 'text')
  assert.ok(p4.type === 'paragraph' && p4.children[0].type === 'text')
  assert.match(session.export(), /!\[本地\]\(\/assets\/cover\.jpg "封面"\)/)
  session.dispose()

  // Per-session override can re-enable unrestricted safe images even when runtime defaults to false.
  const strict = createIntelligentMD({ images: false })
  const override = strict.open({ documentId: 'allow-one', format: 'mdx', images: true })
  override.append('![图](https://example.com/1.png)')
  override.finish()
  assert.deepEqual(override.getSnapshot().diagnostics, [])
  const [first] = override.getSnapshot().tree.children
  assert.ok(first.type === 'paragraph' && first.children[0].type === 'image')
  override.dispose()
})

test('unifies ![alt](url), safe static <img>, and MDC {width/height} while rejecting XSS and withholding unclosed <img>', () => {
  const source = [
    '<img src="https://example.com/a.jpg" alt="西湖" title="断桥" width={480} height="300" />',
    '',
    '行内 <img src="/local.png" alt="本地" width="120"> 图片',
    '',
    '<img src="https://example.com/x.jpg" onerror="alert(1)" />',
    '',
    '<img src="https://example.com/x.jpg" style="width:100%" />',
    '',
    '<div>普通 HTML 仍保持纯文本</div>'
  ].join('\n')

  const parsed = parse({ source, format: 'mdx', catalog: runtime.contracts, final: true })
  assert.deepEqual(parsed.diagnostics, [])
  const [blockImg, inlinePara, xssOnError, xssStyle, rawDiv] = parsed.tree.children
  assert.deepEqual(blockImg, {
    type: 'image',
    url: 'https://example.com/a.jpg',
    alt: '西湖',
    title: '断桥',
    width: 480,
    height: 300
  })
  assert.ok(inlinePara.type === 'paragraph')
  assert.deepEqual(inlinePara.children[1], { type: 'image', url: '/local.png', alt: '本地', width: 120 })
  assert.equal(xssOnError.type, 'text')
  assert.equal(xssStyle.type, 'text')
  assert.equal(rawDiv.type, 'text')

  // Streaming withholds unclosed `<img ...` at tail without touching inline code spans.
  const partial = parse({ source: '前文 <img src="https://example.com/a', format: 'mdx', catalog: runtime.contracts, final: false })
  assert.equal(partial.pending.length, 1)
  assert.deepEqual(partial.tree.children, [{ type: 'paragraph', children: [{ type: 'text', value: '前文' }] }])
  const inCode = parse({ source: '示例 `<img src="x"`', format: 'mdx', catalog: runtime.contracts, final: false })
  assert.deepEqual(inCode.pending, [])

  // MDC trailing `{width="..." height="..."}` attaches dimensions to the same ImageNode.
  const mdcSized = parse({
    source: '![西湖](https://example.com/a.jpg){width="480" height="300"} 后文',
    format: 'mdc',
    catalog: runtime.contracts,
    final: true
  })
  assert.ok(mdcSized.tree.children[0].type === 'paragraph')
  assert.deepEqual(mdcSized.tree.children[0].children[0], {
    type: 'image',
    url: 'https://example.com/a.jpg',
    alt: '西湖',
    width: 480,
    height: 300
  })
  assert.deepEqual(mdcSized.tree.children[0].children[1], { type: 'text', value: ' 后文' })
})
