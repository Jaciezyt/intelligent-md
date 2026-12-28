import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@intelligent-md/parser'
import { createIntelligentMD, type ComponentRegistry } from '@intelligent-md/runtime'

const runtime = createIntelligentMD({ components: {
  Card: { component: {}, preview: true },
  Slider: {},
  Button: {},
  Plot: { component: {}, preview: true, contract: { content: 'none', props: { a: { type: 'number' } } } },
  Map: {
    component: {},
    contract: { content: 'none', props: { place: { type: 'string' }, zoom: { type: 'number', default: 8 } }, model: { prop: 'zoom', event: 'change' }, events: { change: { type: 'number' } } },
    actions: { flyTo: { type: 'object', fields: { place: { type: 'string', required: true } } } }
  }
} })

test('preview rejects external services/actions while allowing local model controls and staying private', () => {
  const invalid: ComponentRegistry[] = [
    { Card: { component: {}, preview: true, services: ['read'] } },
    { Card: { component: {}, preview: true, actions: { start: { type: 'object', fields: {} } } } },
    { Card: { component: {}, preview: true, requires: { props: { title: ['read'] } } } }
  ]
  for (const components of invalid) assert.throws(() => createIntelligentMD({ components }), /preview/)
  assert.doesNotThrow(() => createIntelligentMD({ components: { Slider: { component: {}, preview: 'partial' } } }))
  assert.doesNotMatch(runtime.generatePrompt({ format: 'mdx' }), /preview/)
})

test('MDC keeps local leaf attributes hidden until the closing line and previews recovered layouts', () => {
  const session = runtime.open({ documentId: 'live', format: 'mdc', recoverDisplayProps: true })
  for (const ch of '::plot{a=2}\n::') {
    session.append(ch)
    session.flush()
    assert.deepEqual(session.getSnapshot().tree.children, [])
  }
  session.append('\n::grid{columns=2}\n:::card{:title="图像"}\n已收到')
  session.flush()
  const frame = session.getSnapshot()
  assert.deepEqual(Object.values(frame.nodes).map(n => n.props), [{ a: 2 }, { columns: 2, gap: 'md' }, { title: '图像' }])
  assert.match(JSON.stringify(frame.tree), /已收到/)
  assert.ok(frame.diagnostics.every(d => d.code === 'RECOVERED_PROP'))
  session.append('\n:::\n::')
  session.finish()
  assert.deepEqual(session.getSnapshot().tree, frame.tree)
  session.dispose()
})

test('multiline MDX openings retain offsets and do not expose partial attributes', () => {
  const run = (source: string, final = true) => parse({ format: 'mdx', source, final, catalog: runtime.contracts })
  const start = '<stack\r\n gap="md"\r\n>\r\n<Card\r\ntitle="😀 > 0"\r\n>\r\n'
  const plot = '<Plot\r\n  a={\r\n  2\r\n  }\r\n/>'
  for (let end = 1; end < plot.length; end++) {
    const frame = run(start + plot.slice(0, end), false)
    assert.deepEqual(frame.diagnostics, [])
    const stack = frame.tree.children[0]
    assert.ok(stack.type === 'component' && stack.children[0].type === 'component')
    assert.deepEqual(stack.children[0].children, [])
    assert.equal(frame.pending.length, 3)
  }
  const source = start + plot + '\r\n</Card>\r\n</stack>'
  const result = run(source)
  assert.deepEqual(result.diagnostics, [])
  const path = 'root.children[0].children[0].children[0]'
  const full = result.ranges.get(path)!
  const prop = result.ranges.get(path + '.props.a')!
  assert.equal(source.slice(full.start, full.end), plot)
  assert.equal(source.slice(prop.start, prop.end), 'a={\r\n  2\r\n  }')
  const inline = run('<Card\n title="标题"\n>内文</Card>')
  assert.deepEqual(inline.diagnostics, [])
  assert.match(JSON.stringify(inline.tree), /内文/)
})

test('multiline tag scanning respects headings, attribute contents and trailing junk', () => {
  const run = (source: string) => parse({ format: 'mdx', source, final: true, catalog: runtime.contracts })
  const broken = run('<Plot\n a={1}\n\n## 后文\n<Plot a={2} />')
  assert.deepEqual(broken.tree.children.map(n => n.type), ['text', 'heading', 'component'])
  const quoted = run('<Card\n title="开头\n\n## 伪标题\n<Plot />\n"\n/>')
  assert.deepEqual(quoted.diagnostics, [])
  assert.equal(quoted.tree.children.length, 1)
  const tail = run('<Plot\n a={1}\n/>额外文本\n<Plot a={2} />')
  assert.deepEqual(tail.diagnostics.map(d => d.code), ['UNSUPPORTED_SYNTAX'])
  assert.deepEqual(tail.tree.children.map(n => n.type), ['text', 'component'])
  assert.match(JSON.stringify(tail.tree), /额外文本/)
})

for (const format of ['mdx', 'mdc'] as const) {
  const mdx = format === 'mdx'
  const run = (source: string, final = true) => parse({ format, source, final, catalog: runtime.contracts })

  test(format + ' exports the two supported math delimiters in prompt syntax', () => {
    const schema = JSON.parse(runtime.generatePrompt({ format }))
    assert.deepEqual(schema.syntax.math, { inline: '$...$', display: '$$\n...\n$$' })
  })

  test(format + ' inline and block TeX keep UTF-16 positions, syntax, code and literal prices', () => {
    const tex = '$\\frac{x_1}{y^{2}} + \\$5$'
    const source = ['演示😀 ' + tex + '，`$x$`。', '', '$$', '{x+y}', '\\leq z', '$$', '', '$$x^2$$',
      '', '~~~', '$$x$$', '~~~', '', '费用 \\$5、$10 和 $20'].join('\r\n')
    const { tree, diagnostics, ranges } = run(source)
    assert.deepEqual(diagnostics, [])
    const [first, block, compact, code, prices] = tree.children
    assert.ok(first.type === 'paragraph' && prices.type === 'paragraph')
    assert.deepEqual(first.children[1], { type: 'inlineMath', value: tex.slice(1, -1) })
    assert.deepEqual(first.children[3], { type: 'inlineCode', value: '$x$' })
    assert.deepEqual(block, { type: 'math', value: '{x+y}\r\n\\leq z' })
    assert.deepEqual(compact, { type: 'math', value: 'x^2' })
    assert.deepEqual(code, { type: 'code', value: '$$x$$' })
    assert.ok(prices.children.every(n => n.type === 'text'))
    const range = ranges.get('root.children[0].children[1]')!
    assert.equal(source.slice(range.start, range.end), tex)
  })

  test(format + ' streaming withholds unclosed trailing inline math and releases prices on newline or finish', () => {
    for (const partial of ['当 $', '当 $a>0', '当 $a + ', '当 $a*b*c', '当 $\\frac{1}{2}']) {
      const frame = run(partial, false)
      assert.deepEqual(frame.diagnostics, [], partial)
      assert.equal(frame.pending.length, 1, partial)
      assert.deepEqual(frame.tree.children, [{ type: 'paragraph', children: [{ type: 'text', value: '当' }] }], partial)
    }
    const closed = run('当 $a>0$', false)
    assert.deepEqual(closed.pending, [])
    assert.deepEqual(closed.tree.children, [{
      type: 'paragraph',
      children: [{ type: 'text', value: '当 ' }, { type: 'inlineMath', value: 'a>0' }]
    }])

    // Second unclosed formula preserves earlier completed math on the same line.
    const second = run('当 $a>0$ 且 $b<0', false)
    assert.equal(second.pending.length, 1)
    assert.deepEqual(second.tree.children, [{
      type: 'paragraph',
      children: [{ type: 'text', value: '当 ' }, { type: 'inlineMath', value: 'a>0' }, { type: 'text', value: ' 且' }]
    }])

    // Works in headings, lists, blockquotes, leading display-math `$`, and open preview containers.
    assert.deepEqual(run('## 标题 $y=ax', false).tree.children, [{ type: 'heading', depth: 2, children: [{ type: 'text', value: '标题' }] }])
    assert.deepEqual(run('$', false).tree.children, [])
    assert.equal(run('$', false).pending.length, 1)
    const inCard = run((mdx ? '<Card>\n' : '::card\n') + '当 $a>0', false)
    assert.ok(inCard.tree.children[0].type === 'component')
    assert.deepEqual(inCard.tree.children[0].children, [{ type: 'paragraph', children: [{ type: 'text', value: '当' }] }])

    // Escaped, spaced, double `$`, code spans, fenced blocks, links and completed math after a price are never withheld.
    for (const literal of ['费用 \\$100', '当 $ ', '费用 $$100', '看 `$a', '```\n$a>0', '看 [点](https://a.com/$x)', '价格 $100 和 $a>0$']) {
      const frame = run(literal, false)
      assert.ok(JSON.stringify(frame.tree).includes('$') || literal.endsWith('$a>0$'), literal)
      if (!literal.includes('`')) assert.deepEqual(frame.pending, [], literal)
    }

    // Literal prices release immediately on newline or final finish.
    assert.deepEqual(run('预算 $100', false).tree.children, [{ type: 'paragraph', children: [{ type: 'text', value: '预算' }] }])
    assert.deepEqual(run('预算 $100\n', false).tree.children, [{ type: 'paragraph', children: [{ type: 'text', value: '预算 $100' }] }])
    assert.deepEqual(run('预算 $100', true).tree.children, [{ type: 'paragraph', children: [{ type: 'text', value: '预算 $100' }] }])
  })

  test(format + ' streaming markup is withheld until the opening line is complete', () => {
    const opening = mdx ? '<stack gap="md">' : '::stack{gap="md"}\n'
    for (let i = 1; i < opening.length; i++) {
      const frame = run(opening.slice(0, i), false)
      assert.deepEqual(frame.tree.children, [], opening.slice(0, i))
      assert.equal(frame.pending.length, 1)
      assert.deepEqual(frame.diagnostics, [])
    }
    const source = opening + '\n文字\n\n$$\n\\frac{1}'
    const layout = run(source, false).tree.children[0]
    assert.ok(layout.type === 'component')
    assert.deepEqual(layout.children.map(n => n.type), ['paragraph'])
    const stopped = run(source)
    assert.deepEqual(stopped.diagnostics.map(d => d.code), ['UNCLOSED_COMPONENT', 'UNCLOSED_MATH'])
    assert.ok(JSON.stringify(stopped.tree).includes('frac'))
  })

  test(format + ' math protects component-like lines and incomplete equations recover locally', () => {
    const inner = mdx ? '<Slider bind="zoom" />' : '::slider{bind="zoom"}\n::'
    const partial = '$$\n' + inner + '\n'
    const frame = run(partial, false)
    assert.equal(frame.pending.length, 1)
    assert.deepEqual(frame.diagnostics, [])
    assert.ok(frame.tree.children.every(n => n.type !== 'component'))
    assert.deepEqual(run(partial + '$$').tree.children, [{ type: 'math', value: inner }])
    assert.deepEqual(run('$$x^', false).tree.children, [])
    const broken = '$$\n\\frac{x}\n\n## 后文\n正文'
    assert.ok(JSON.stringify(run(broken, false).tree).includes('后文'))
    const cut = run(broken)
    assert.deepEqual(cut.diagnostics.map(d => d.code), ['UNCLOSED_MATH'])
    assert.deepEqual(cut.tree.children.map(n => n.type), ['text', 'heading', 'paragraph'])
    const stray = run('$$\n' + (mdx ? '</Card>' : '::') + '\n' + inner)
    assert.deepEqual(stray.tree.children.map(n => n.type), ['text'])
    const close = mdx ? '<Stack>\n$$\nx\n</Stack>' : '::stack\n$$\nx\n::'
    const result = run(close + '\n\n## 后文')
    assert.deepEqual(result.diagnostics.map(d => d.code), ['UNCLOSED_MATH'])
    assert.deepEqual(result.tree.children.map(n => n.type), ['component', 'heading'])
  })

  test(format + ' all layout shells stream child blocks with stable identity over every later character', () => {
    for (const name of ['Stack', 'Grid', 'Box', 'Row']) {
      const opening = mdx ? '<' + name + '>\n<Card title="说明">\n' : '::' + name.toLowerCase() + '\n:::card{title="说明"}\n'
      const prefix = opening + '已到达 $x$\n' + (mdx ? '<Plot a={1} />\n' : '::::plot{:a="1"}\n::::\n')
      const suffix = '继续\n' + (mdx ? '</Card>\n</' + name + '>' : ':::\n::')
      const session = runtime.open({ documentId: name, format })
      session.append(prefix)
      session.flush()
      const frame = session.getSnapshot()
      assert.equal(frame.pending.length, 2)
      const plot = 'root.children[0].children[0].children[1]'
      assert.ok(frame.nodes[plot]?.key.endsWith(':Plot'))
      for (const ch of suffix) {
        session.append(ch)
        session.flush()
        assert.equal(session.getSnapshot().nodes[plot], frame.nodes[plot])
      }
      session.finish()
      assert.deepEqual(session.getSnapshot().pending, [])
      assert.equal(session.getSnapshot().nodes[plot], frame.nodes[plot])
      assert.deepEqual(session.getSnapshot().tree, run(prefix + suffix).tree)
      session.dispose()
    }
  })

  test(format + ' interrupted props, unknown containers and external-effect children stay withheld while local controls mount in order', () => {
    const opening = mdx ? '<stack>\n' : '::stack\n'
    const prefix = opening + '已确认\n'
    const cut = run(prefix + (mdx ? '<Plot a={' : ':::plot{:a="'), false)
    assert.ok(cut.tree.children[0].type === 'component')
    assert.deepEqual(cut.tree.children[0].children, [{ type: 'paragraph', children: [{ type: 'text', value: '已确认' }] }])
    assert.equal(cut.pending.length, 2)
    const unknown = run((mdx ? '<Unknown>\n' : '::unknown\n') + prefix, false)
    assert.equal(unknown.tree.children[0].type, 'text')

    // Components with external actions/services stay withheld until ancestors close.
    const withheld = runtime.open({ documentId: 'stop-map', format })
    withheld.append(prefix + (mdx ? '<Map place="杭州" bind="zoom" />' : ':::map{place="杭州" bind="zoom"}\n:::\n'))
    withheld.finish()
    assert.deepEqual(withheld.getSnapshot().state, {})
    assert.deepEqual(Object.values(withheld.getSnapshot().nodes).map(n => n.key.split(':').at(-1)), ['Stack'])
    withheld.dispose()

    // Completed local controls without external services/actions mount in source order
    // inside open preview containers and keep stable identity when the parent closes.
    const local = runtime.open({ documentId: 'local-order', format })
    const sliderTag = mdx ? '<Slider bind="zoom" value={12} />\n' : ':::slider{bind="zoom" :value="12"}\n:::\n'
    const plotTag = mdx ? '<Plot a={1} />\n' : ':::plot{:a="1"}\n:::\n'
    local.append(prefix + sliderTag + plotTag)
    local.flush()
    const mid = local.getSnapshot()
    const sliderPath = 'root.children[0].children[1]'
    const plotPath = 'root.children[0].children[2]'
    assert.equal(mid.state.zoom, 12)
    assert.ok(mid.nodes[sliderPath]?.key.endsWith(':Slider'))
    assert.ok(mid.nodes[plotPath]?.key.endsWith(':Plot'))
    local.append(mdx ? '</stack>' : '::\n')
    local.finish()
    const done = local.getSnapshot()
    assert.equal(done.nodes[sliderPath]?.key, mid.nodes[sliderPath]?.key)
    assert.equal(done.nodes[plotPath]?.key, mid.nodes[plotPath]?.key)
    assert.deepEqual(done.diagnostics, [])
    local.dispose()
  })
}
