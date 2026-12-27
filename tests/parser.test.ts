import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCatalog, type ComponentContract, type DocNode, type Shape } from '@intelligent-md/core'
import { parse } from '@intelligent-md/parser'

const read = (name: string) => readFileSync(new URL('../docs/plan/examples/' + name, import.meta.url), 'utf8')
const expected = JSON.parse(read('hangzhou.tree.json'))
const recovery: Array<{
  id: string;
  mdx: string | string[];
  mdc: string | string[]
  expect: { diagnostic: string | null; textInOrder?: string[]; topLevelHeading?: string; codeContains?: string; disabledLabel?: string }
}> = JSON.parse(read('recovery.json'))
const number: Shape = { type: 'number' }
const catalog: ComponentContract[] = [
  { name: 'Slider', props: { min: number, max: number }, content: 'none' },
  { name: 'Card', props: { title: { type: 'string' }, zoomLevel: number }, content: 'blocks' },
  { name: 'Map', props: { place: { type: 'string' } }, content: 'none', actions: {
    flyTo: { type: 'object', fields: { place: { type: 'string', required: true, minLength: 1 } } }
  } },
  { name: 'Button', props: {}, content: 'inline' }
]
function visible(nodes: DocNode[]): string {
  return nodes.map(n => 'value' in n ? n.value : 'children' in n ? visible(n.children) : '').join('\n')
}

test('failed registrations point at a field and preserve the last catalog', () => {
  const prior = createCatalog(catalog)
  const extra: ComponentContract = { name: 'Other', props: { value: number }, content: 'none' }
  assert.throws(() => createCatalog([...catalog, { ...extra, aliases: ['slider'] }]), /aliases/)
  assert.throws(() => createCatalog([{ ...extra, props: { value: { type: 'number', min: 1, default: 0 } } }]), /props.value.default/)
  assert.throws(() => createCatalog([{ ...extra, model: { prop: 'value', event: 'change' } }]), /model.event/)
  assert.equal(prior.get('slider')?.name, 'Slider')
  assert.equal(prior.has('Other'), false)
})

test('mdc: min and :min conflict in either order at the second attribute', () => {
  for (const [first, second] of [['min="0"', ':min="1"'], [':min="1"', 'min="0"']] as const) {
    const block = `::slider{${first} ${second}}\n::`
    const source = `${block}\n\n后文`
    const { tree, diagnostics } = parse({ source, format: 'mdc', catalog, final: true })
    const conflicts = diagnostics.filter(d => d.code === 'DUPLICATE_PROP')
    assert.equal(conflicts.length, 1, block)
    const { start, end } = conflicts[0].range!
    assert.equal(source.slice(start, end), second)
    assert.deepEqual(tree.children, [
      { type: 'text', value: block },
      { type: 'paragraph', children: [{ type: 'text', value: '后文' }] }
    ])
  }
})

for (const format of ['mdx', 'mdc'] as const) {
  const run = (source: string, final = true) => parse({ source, format, catalog, final })
  const mdx = format === 'mdx'
  test(`${format}: line-leading code span does not shift recovery fences`, () => {
    const source = (mdx ? '<Card>' : '::card') + '\n\n```x```\n\n```\n\n## 假\n```\n\n## 下午行程\n\n游湖。\n'
    const { tree: { children }, diagnostics } = run(source)
    assert.deepEqual(diagnostics.map(d => d.code), ['UNCLOSED_COMPONENT'])
    assert.deepEqual(children.filter(n => n.type === 'heading'), [
      { type: 'heading', depth: 2, children: [{ type: 'text', value: '下午行程' }] }
    ])
    assert.deepEqual(children.at(-1), { type: 'paragraph', children: [{ type: 'text', value: '游湖。' }] })
  })
  test(`${format}: inline backticks and tilde fences preserve component boundaries`, () => {
    const open = mdx ? '<Card>' : '::card'
    const close = mdx ? '</Card>' : '::'
    const body = `${open}\n\n## 假`
    const source = ['```a`b```', '', '~~~lang`x`', body, '~~~~', '', open, close].join('\n')
    const { tree, diagnostics } = run(source)
    assert.deepEqual(diagnostics, [])
    assert.deepEqual(tree.children, [
      { type: 'paragraph', children: [{ type: 'inlineCode', value: 'a`b' }] },
      { type: 'code', lang: 'lang`x`', value: body },
      { type: 'component', name: 'Card', props: {}, children: [] }
    ])
  })
  test(`${format}: original Hangzhou fixture vs handwritten tree`, () => {
    const source = read(`hangzhou.${format}`)
    const { tree, diagnostics, pending, ranges } = run(source)
    assert.deepStrictEqual(tree, expected)
    assert.deepStrictEqual(JSON.parse(JSON.stringify(tree)), expected)
    assert.deepEqual(diagnostics, [])
    assert.deepEqual(pending, [])
    const r = ranges.get('root.children[1].props.min')!
    assert.equal(source.slice(r.start, r.end), mdx ? 'min={0}' : ':min="0"')
  })
  for (const row of recovery) {
    test(`${format}: ${row.id} (parser assertions only)`, () => {
      const chunks = row[format]
      const source = typeof chunks === 'string' ? chunks : chunks.join('')
      if (Array.isArray(chunks)) {
        const preview = run(chunks[0], false)
        assert.deepEqual(preview.diagnostics, [])
        assert.equal(preview.pending.length, 1)
        assert.ok(!preview.tree.children.some(n => n.type === 'component'))
      }
      const { tree: { children }, diagnostics, pending } = run(source)
      assert.deepEqual(pending, [])
      assert.deepEqual(diagnostics.map(d => d.code), row.expect.diagnostic ? [row.expect.diagnostic] : [])
      for (const { range } of diagnostics) assert.ok(range && source.slice(range.start, range.end))
      const text = visible(children)
      let pos = 0
      for (const part of row.expect.textInOrder ?? []) {
        const i = text.indexOf(part, pos)
        assert.ok(i >= pos, part)
        pos = i + part.length
      }
      if (row.expect.topLevelHeading) {
        assert.ok(children.some(n => n.type === 'heading' && n.depth === 2 && visible(n.children) === row.expect.topLevelHeading))
        assert.deepEqual(children.at(-1), { type: 'paragraph', children: [{ type: 'text', value: '游湖。' }] })
      }
      if (row.expect.codeContains) assert.ok(children.some(n => n.type === 'code' && n.value.includes(row.expect.codeContains!)))
      if (row.expect.disabledLabel) assert.ok(children.some(n => n.type === 'component' && !n.action && visible(n.children) === row.expect.disabledLabel))
      if (row.id === 'missing-end') assert.equal(diagnostics[0].range?.start, source.indexOf(mdx ? '<Card>' : '::card'))
      const components = children.filter(n => n.type === 'component')
      if (['unknown-wrapper', 'code-only', 'missing-end'].includes(row.id)) assert.equal(components.length, 0)
      if (row.id === 'duplicate-id') assert.deepEqual(components, [{ type: 'component', name: 'Map', id: 'travel-map', bind: 'zoom', props: {}, children: [] }])
      if (row.id === 'split-place') assert.deepEqual(components, [expected.children[2]])
    })
  }
  test(`${format}: nested blocks and a real heading inside a closed card`, () => {
    const source = mdx ? '<Card title="行程">\n\n第一站 **西湖**\n\n<Slider bind="zoom" min={0} max={18} />\n\n## 结束\n</Card>'
      : '::card{title="行程"}\n\n第一站 **西湖**\n\n:::slider{bind="zoom" :min="0" :max="18"}\n:::\n\n## 结束\n::'
    const result = run(source)
    assert.deepEqual(result.diagnostics, [])
    assert.deepEqual(result.tree.children, [{ type: 'component', name: 'Card', props: { title: '行程' }, children: [
      { type: 'paragraph', children: [{ type: 'text', value: '第一站 ' }, { type: 'strong', children: [{ type: 'text', value: '西湖' }] }] },
      expected.children[1], { type: 'heading', depth: 2, children: [{ type: 'text', value: '结束' }] }
    ] }])
  })
  test(`${format}: diagnostic slices use UTF-16 even after emoji and CRLF`, () => {
    for (const bad of [mdx ? 'zoomLevel={f()}' : ':zoomLevel="f()"', mdx ? 'zoomLevel={2}' : ':zoomLevel="2"']) {
      const before = bad.includes('f') ? '' : mdx ? 'zoom-level={1} ' : ':zoom-level="1" '
      const block = mdx ? `<Card title="0" ${before}${bad} />` : `::card{title="0" ${before}${bad}}\r\n::`
      const source = `中文😀\r\n\r\n${block}\r\n\r\n## 后文`
      const result = run(source)
      assert.equal(result.diagnostics.length, 1)
      const { start, end } = result.diagnostics[0].range!
      assert.equal(source.slice(start, end), bad)
      assert.equal(result.tree.children.at(-1)?.type, 'heading')
    }
  })
  test(`${format}: no recovery into a fenced block or multiline quoted attribute`, () => {
    const open = mdx ? '<Card title="假\n\n## 假标题\n">' : '::card{title="假\n\n## 假标题\n"}'
    const source = `${open}\n\n~~~\n${mdx ? '</Card>' : '::'}\n\n## 围栏\n~~~\n\n## 真标题\n\n正文`
    const result = run(source)
    assert.deepEqual(result.diagnostics.map(d => d.code), ['UNCLOSED_COMPONENT'])
    assert.deepEqual(result.tree.children.map(n => n.type), ['text', 'heading', 'paragraph'])
    assert.ok(visible(result.tree.children).includes('真标题'))
  })
  test(`${format}: inline code, escapes and expression ranges`, () => {
    const tag = mdx ? '<Map />' : '::map\n::'
    const expr = mdx ? '{user.name}' : '{{user.name}}'
    const source = `示例 \`\`a\n${tag}\nb\`\`\n\n\\${tag.split('\n')[0]}\n\n文本 ${expr} 和 \`${expr}\``
    const { tree, diagnostics } = run(source)
    assert.equal(diagnostics.length, 1)
    const range = diagnostics[0].range!
    assert.equal(source.slice(range.start, range.end), expr)
    assert.ok(tree.children.every(n => n.type === 'paragraph'))
  })
  test(`${format}: typed JSON and quoted zero are distinct`, () => {
    const source = mdx ? '<Card title="0" zoomLevel={0} />' : '::card{title="0" :zoom-level="0"}\n::'
    assert.deepEqual(run(source).tree.children, [{ type: 'component', name: 'Card', children: [], props: { title: '0', zoomLevel: 0 } }])
  })
  test(`${format}: default recovery, required fields and disabling only the action`, () => {
    const fieldCatalog: ComponentContract[] = [...catalog, { name: 'Box', content: 'blocks', props: {
      label: { type: 'string', required: true },
      count: { type: 'integer', default: 1 }
    } }]
    const source = mdx
      ? '<Box label="ok" count={false} />\n\n<Box />\n\n<Button action="bad">可读</Button>\n\n## 后文'
      : '::box{label="ok" :count="false"}\n::\n\n::box\n::\n\n::button{action="bad"}\n可读\n::\n\n## 后文'
    const result = parse({ source, catalog: fieldCatalog, format, final: true })
    assert.deepEqual(result.diagnostics.map(d => d.recovery), ['default', 'text', 'disable'])
    const [box, fallback, button, heading] = result.tree.children
    assert.ok(box.type === 'component' && box.props.count === 1)
    assert.equal(fallback.type, 'text')
    assert.ok(button.type === 'component' && !button.action && visible(button.children) === '可读')
    assert.equal(heading.type, 'heading')
  })
  test(`${format}: script and comment contents cannot introduce components`, () => {
    const tag = mdx ? '<Map />' : '::map\n::'
    const result = run(`<script>\n${tag}\n</script>\n\n<!--\n${tag}\n-->\n\n## 后文`)
    assert.deepEqual(result.tree.children.map(n => n.type), ['text', 'text', 'heading'])
  })
  test(`${format}: Markdown and inert HTML`, () => {
    const { tree, diagnostics } = run('1. *item*\n\n> [ok](/x)\n\n`<Map />`\n\n<div>hello</div>\n\n[bad](javascript:alert)')
    assert.deepEqual(tree.children.map(n => n.type), ['list', 'blockquote', 'paragraph', 'text', 'paragraph'])
    assert.equal(diagnostics[0]?.code, 'UNSAFE_LINK')
    assert.ok(!JSON.stringify(tree).includes('"type":"component"'))
  })
}

for (const format of ['mdx', 'mdc'] as const) {
  const mdx = format === 'mdx'
  const map = mdx ? '<Map place="杭州" />' : '::map{place="杭州"}\n::'
  const inner = mdx ? map : ':::map{place="杭州"}\n:::'
  const run = (source: string, limits = {}) => parse({ source, format, final: true, catalog, limits })
  test(format + ': unknown wrappers expose static content without tags, props, links or actions', () => {
    const source = mdx ? '<Unknown label="secret">\n可读\n' + inner + '\n</Unknown>' : '::unknown{label="secret"}\n可读\n' + inner + '\n::'
    assert.deepEqual(run(source).tree.children, [{ type: 'text', value: '可读' }])
    assert.equal(visible(run(mdx ? '<Unknown />' : '::unknown\n::').tree.children), 'Component unavailable')
  })
  test(format + ': configurable limits keep the good prefix and recover at a complete boundary', () => {
    const after = '\n\n## 后文'
    const source = '## 前言\n\n' + map + after
    const result = run(source, { maxAttributeLength: 3 })
    assert.deepEqual(result.tree.children.map(n => n.type), ['heading', 'text', 'heading'])
    assert.equal(result.diagnostics[0].code, 'ATTRIBUTE_LIMIT')
    const nested = run((mdx ? '<Card>\n' + inner + '\n</Card>' : '::card\n' + inner + '\n::') + after, { maxDepth: 1 })
    assert.equal(nested.diagnostics[0].code, 'INVALID_NESTING')
    assert.equal(nested.tree.children.at(-1)?.type, 'heading')
    const cut = run(source, { maxInputLength: source.indexOf('州') })
    assert.deepEqual(cut.pending, [])
    assert.equal(cut.diagnostics.at(-1)?.code, 'INPUT_LIMIT')
    assert.ok(cut.tree.children.every(n => n.type !== 'component'))
    assert.equal(visible(cut.tree.children.slice(1)).replaceAll('\n', ''), (map + after).replaceAll('\n', ''))
    const prefix = parse({ source: map.slice(0, map.indexOf('州')), catalog, final: false, format, limits: { maxPendingLength: 4 } })
    assert.equal(prefix.diagnostics[0].code, 'PENDING_LIMIT')
    assert.deepEqual(prefix.pending, [])
    assert.equal(run(map, { maxPendingLength: 4 }).tree.children[0].type, 'component')
    assert.throws(() => run(map, { maxDepth: 0 }), /limits.maxDepth/)
  })
}
test('unsupported namespaces, named slots, component YAML and inline extensions remain inert', () => {
  for (const source of ['<UI.Card>\n<Map />\n</UI.Card>', '::card\n#title\n:::map\n:::\n::',
    '::card\n---\ntitle: x\n---\n:::map\n:::\n::', '正文 :badge[标签]', '<Card>a</Card><Card>b</Card>']) {
    const result = parse({ catalog, source, format: source.startsWith('<') ? 'mdx' : 'mdc', final: true })
    assert.deepEqual(result.diagnostics.map(d => d.code), ['UNSUPPORTED_SYNTAX'])
    assert.ok(result.tree.children.every(n => n.type !== 'component'))
  }
})

test('unclosed attribute quotes recover following headings at EOF and invalid preview containers clear pending', () => {
  for (const format of ['mdx', 'mdc'] as const) {
    const broken = format === 'mdx'
      ? '<Card title="未闭合\n\n## 后文\n\n正文'
      : '::card{title="未闭合\n\n## 后文\n\n正文'
    const finished = parse({ catalog, source: broken, format, final: true })
    assert.equal(finished.diagnostics[0].code, 'UNCLOSED_COMPONENT')
    assert.deepEqual(finished.tree.children.map(n => n.type), ['text', 'heading', 'paragraph'])
    const streaming = parse({ catalog, source: broken, format, final: false })
    assert.equal(streaming.tree.children.some(n => n.type === 'heading'), false)
  }
  const previewCatalog: ComponentContract[] = [{
    name: 'Box',
    content: 'blocks',
    preview: true,
    props: { title: { type: 'string' } }
  }]
  const overLimit = parse({
    catalog: previewCatalog,
    source: '<Box title="1234567890">\n正文',
    format: 'mdx',
    final: false,
    limits: { maxAttributeLength: 5 }
  })
  assert.deepEqual(overLimit.pending, [])
  assert.equal(overLimit.diagnostics[0].code, 'ATTRIBUTE_LIMIT')
  assert.equal(overLimit.tree.children[0].type, 'text')
})
