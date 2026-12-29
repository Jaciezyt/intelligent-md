import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { convert, parse, serialize } from '@intelligent-md/parser'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { mapContract } from '@intelligent-md/map/contract'
import { functionPlotContract } from '@intelligent-md/function-plot/contract'

const read = (name: string) => readFileSync(new URL('../docs/examples/' + name, import.meta.url), 'utf8')
const runtime = createIntelligentMD({
  components: {
    Card: {},
    Slider: {},
    Button: {},
    Map: { ...mapContract, component: 'map' },
    FunctionPlot: { ...functionPlotContract, component: 'plot' }
  }
})

test('MDX serializer emits blank lines around block JSX, PascalCase names, escaped prose and clean imports', () => {
  const source = [
    '---',
    'title: 测试文章',
    'tags: [mdx, blog]',
    '---',
    '',
    '<stack gap="lg">',
    '<Card title="标题">',
    '## 小节',
    '',
    '区间 0 <= a < b 且 {expr} 与价格 $100 和公式 $x^2 + \\{1\\}$。',
    '',
    '<Button action="m.flyTo" args={{"place":"西湖"}}>',
    '查看西湖',
    '</Button>',
    '</Card>',
    '</stack>'
  ].join('\n')

  const parsed = parse({ source, format: 'mdx', catalog: runtime.contracts, final: true })
  const out = serialize(parsed.tree, {
    format: 'mdx',
    catalog: runtime.contracts,
    imports: {
      Stack: { from: '@intelligent-md/react/blog', imported: 'Stack' },
      Card: '@/components/Card',
      Button: '@/components/Button',
      Unused: '@/components/Unused'
    }
  })

  assert.match(out, /^---\ntitle: 测试文章/)
  assert.match(out, /import Button from "@\/components\/Button"/)
  assert.match(out, /import Card from "@\/components\/Card"/)
  assert.match(out, /import \{ Stack \} from "@intelligent-md\/react\/blog"/)
  assert.doesNotMatch(out, /Unused/)
  assert.match(out, /<Stack gap="lg">\n\n<Card title="标题">\n\n## 小节/)
  assert.match(out, /<Button action="m\.flyTo" args=\{\{"place":"西湖"\}\}>查看西湖<\/Button>/)
  assert.match(out, /0 \\<= a \\< b 且 \\\{expr\\\} 与价格 \\\$100 和公式 \$x\^2 \+ \\\{1\\\}\$/)
})

test('MDC serializer uses standard outer-more-colons nesting and auto-promotes backslash/quote props to YAML', () => {
  const layoutMdx = read('layout.mdx')
  const mdc = convert({
    source: layoutMdx,
    from: 'mdx',
    to: 'mdc',
    catalog: runtime.contracts,
    mdcProps: 'inline'
  })
  assert.deepEqual(mdc.diagnostics, [])
  assert.match(mdc.content, /^:::::stack\{gap="lg"\}/)
  assert.match(mdc.content, /\n::divider\n::\n/)
  assert.match(mdc.content, /\n::::grid\{:columns="2" gap="md"\}/)

  const reparsed = parse({ source: mdc.content, format: 'mdc', catalog: runtime.contracts, final: true })
  assert.deepEqual(reparsed.diagnostics, [])
  assert.deepEqual(reparsed.tree, mdc.tree)

  const plotMdx = '<FunctionPlot xMin={-4} xMax={4} curves={[{"expression":"sin(x)","label":"$y=\\\\sin x$"}]} />'
  const autoMdc = convert({ source: plotMdx, from: 'mdx', to: 'mdc', catalog: runtime.contracts })
  assert.match(autoMdc.content, /::function-plot\n---\n/)
  assert.match(autoMdc.content, /curves:/)
})

test('round-trip MDX <-> MDC preserves tree for hangzhou, layout and rich blog markdown', () => {
  const blogDoc = [
    '---',
    'title: 完整博客',
    'count: 3',
    '---',
    '',
    '## 概览',
    '',
    '![封面](https://example.com/a.png "封面图") ~~旧版~~ **新版**',
    '',
    '- [x] 完成解析',
    '- [ ] 发布上线',
    '',
    '| 名称 | 值 |',
    '| :--- | ---: |',
    '| 缩放 | 12 |',
    '',
    '<Stack gap="md">',
    '',
    '<Slider bind="zoom" min={0} max={18} />',
    '',
    '<Map id="m1" bind="zoom" place="杭州" />',
    '',
    '<Button action="m1.flyTo" args={{"place":"西湖"}}>定位</Button>',
    '',
    '</Stack>'
  ].join('\n')

  for (const source of [read('hangzhou.mdx'), read('layout.mdx'), blogDoc]) {
    const first = parse({ source, format: 'mdx', catalog: runtime.contracts, final: true })
    assert.deepEqual(first.diagnostics, [])
    const toMdc = serialize(first.tree, { format: 'mdc', catalog: runtime.contracts, mdcProps: 'inline' })
    const backFromMdc = parse({ source: toMdc, format: 'mdc', catalog: runtime.contracts, final: true })
    assert.deepEqual(backFromMdc.diagnostics, [])
    assert.deepEqual(backFromMdc.tree, first.tree)

    const toMdx = serialize(backFromMdc.tree, { format: 'mdx', catalog: runtime.contracts })
    const backFromMdx = parse({ source: toMdx, format: 'mdx', catalog: runtime.contracts, final: true })
    assert.deepEqual(backFromMdx.diagnostics, [])
    assert.deepEqual(backFromMdx.tree, first.tree)
  }
})

test('session.export static mode bakes live state, handles actionFallback, and supports wrapper initialState', () => {
  const session = runtime.open({ format: 'mdx', documentId: 'trip', initialState: { zoom: 10 } })
  session.append(read('hangzhou.mdx'))
  session.finish()
  session.setState('zoom', 15)

  const staticMdx = session.export({
    mode: 'static',
    frontmatter: { title: '杭州一日游' },
    actionFallback: 'text'
  })
  assert.match(staticMdx, /title: 杭州一日游/)
  assert.match(staticMdx, /<Slider max=\{18\} min=\{0\} value=\{15\} \/>/)
  assert.match(staticMdx, /<Map place="杭州" zoom=\{15\} \/>/)
  assert.doesNotMatch(staticMdx, /\b(bind|action|args|id)=/)
  assert.doesNotMatch(staticMdx, /<Button/)
  assert.match(staticMdx, /查看西湖/)

  const dropped = session.export({ mode: 'static', actionFallback: 'drop' })
  assert.doesNotMatch(dropped, /查看西湖/)

  const interactiveWrapped = session.export({
    mode: 'interactive',
    wrapper: 'IntelligentMDBlog',
    includeInitialState: true
  })
  assert.match(interactiveWrapped, /^<IntelligentMDBlog initialState=\{\{"zoom":15\}\}>/)
  assert.match(interactiveWrapped, /bind="zoom"/)
  session.dispose()
})

test('runtime.exportDocument cleans recovered LLM props and generatePrompt supports static mode and frontmatter', () => {
  const messyMdc = '::function-plot{:title="图像" xMin=-4 xMax="4" curves=\'[{"expression":"sin(x)","label":"$\\\\sin x$"}]\'}\n::'
  const cleaned = runtime.exportDocument({
    source: messyMdc,
    from: 'mdc',
    to: 'mdx',
    recoverDisplayProps: true
  })
  assert.ok(cleaned.diagnostics.every(d => d.code === 'RECOVERED_PROP'))
  assert.match(cleaned.content, /<FunctionPlot curves=\{\[\{"expression":"sin\(x\)","label":"\$\\\\sin x\$"\}\]\} title="图像" xMax=\{4\} xMin=\{-4\} \/>/)
  assert.deepEqual(parse({ source: cleaned.content, format: 'mdx', catalog: runtime.contracts, final: true }).diagnostics, [])

  const staticPrompt = JSON.parse(runtime.generatePrompt({
    format: 'mdx',
    mode: 'static',
    frontmatter: ['title', 'date', 'tags']
  }))
  assert.equal(staticPrompt.mode, 'static')
  assert.equal(staticPrompt.attributes, undefined)
  assert.deepEqual(staticPrompt.syntax.frontmatter, { fields: ['title', 'date', 'tags'] })
  assert.equal(staticPrompt.components.Slider.model, undefined)
  assert.equal(staticPrompt.components.Slider.events, undefined)
  assert.equal(staticPrompt.components.Map.actions, undefined)
})
