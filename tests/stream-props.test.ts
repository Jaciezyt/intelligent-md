import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@intelligent-md/parser'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'

const title = { type: 'string', required: true } as const
const rows = {
  type: 'array',
  required: true,
  minLength: 1,
  maxLength: 2,
  items: { type: 'object', fields: { title, values: { type: 'array', items: { type: 'number' } } } }
} as const
const table = {
  component: {},
  contract: { content: 'none', props: { title, rows, note: { type: 'string' } } },
  preview: { items: 'rows' }
} satisfies Registration
const runtime = createIntelligentMD({ components: { Table: table } })

test('item previews require a local leaf with a required object array and stay private to the host', () => {
  for (const invalid of [
    { ...table, services: ['data'] },
    { ...table, contract: { ...table.contract, content: 'blocks' as const } },
    { ...table, preview: { items: 'title' } },
    { ...table, preview: { items: 'missing' } }
  ]) assert.throws(() => createIntelligentMD({ components: { Table: invalid } }), /preview/)
  assert.doesNotMatch(runtime.generatePrompt({ format: 'mdx' }), /preview/)
})

for (const format of ['mdx', 'mdc'] as const) {
  const mdx = format === 'mdx'
  const opening = mdx ? '<Table\n title="表"\n rows={[' : '::table{title="表" :rows=\'['
  const closing = mdx ? ']} note="补充" />' : ']\' note="补充"}\n::\n'
  const first = { title: '😀 }," ] {', values: [1, 2] }
  const second = { title: 'B', values: [3, 4] }
  const prefix = opening + JSON.stringify(first)
  const run = (source: string, final = false) => parse({ source, final, format, catalog: runtime.contracts })

  test(format + ' streams only validated rows without replacing the component or changing source offsets', () => {
    const start = mdx ? '<Stack>\n' + prefix : '::stack\n:' + prefix
    const more = ',\n' + JSON.stringify(second)
    const end = mdx ? closing + '\n</Stack>' : closing.trimEnd() + ':\n::\n'
    const session = runtime.open({ format, documentId: 'rows' })
    const path = 'root.children[0].children[0]'
    session.append(start.slice(0, -1))
    session.flush()
    assert.equal(session.getSnapshot().nodes[path], undefined)
    session.append('}')
    session.flush()
    const initial = session.getSnapshot()
    const info = initial.nodes[path]
    assert.deepEqual(info.props, { title: '表', rows: [first] })
    assert.equal(initial.pending.length, 2)
    const range = run(start).ranges.get(path + '.props.rows')!
    assert.equal(start.slice(range.start, range.end), (mdx ? 'rows={[' : ':rows=\'[') + JSON.stringify(first))
    let count = 0
    for (const char of more + end) {
      session.append(char)
      session.flush()
      const frame = session.getSnapshot()
      assert.deepEqual(frame.diagnostics, [])
      assert.equal(frame.nodes[path].key, info.key)
      assert.deepEqual(frame.nodes[path].props.rows, ++count < more.length ? [first] : [first, second])
    }
    session.finish()
    assert.equal(session.getSnapshot().nodes[path].props.note, '补充')
    assert.deepEqual(session.getSnapshot().tree, run(start + more + end, true).tree)
    assert.deepEqual(session.getSnapshot().pending, [])
    session.dispose()
  })

  test(format + ' item previews keep normal validation, limits, and final recovery', () => {
    for (const partial of [
      prefix.replace('title="表"', ''),
      prefix.replace('title="表"', 'bind="x" title="表"'),
      opening + '{"title":42}',
      opening + '{"title":"a","values":[false]}',
      prefix + ',{"title":"B"},{"title":"C"}'
    ]) {
      const frame = run(partial)
      assert.deepEqual(frame.tree.children, [])
      assert.deepEqual(frame.diagnostics, [])
    }
    const ordinary = createIntelligentMD({ components: { Table: { ...table, preview: true } } })
    const input = { format, source: prefix, final: false, catalog: runtime.contracts }
    assert.deepEqual(parse({ ...input, catalog: ordinary.contracts }).tree.children, [])
    assert.deepEqual(parse({ ...input, limits: { maxAttributeLength: 10 } }).tree.children, [])
    assert.equal(parse({ ...input, limits: { maxPendingLength: 10 } }).diagnostics[0].code, 'PENDING_LIMIT')
    assert.equal(run(prefix, true).diagnostics[0].code, 'UNCLOSED_COMPONENT')
    const bad = run(prefix + ',{"title":42}' + closing + '\n\n## 后文', true)
    assert.equal(bad.diagnostics[0].code, 'INVALID_PROP')
    assert.deepEqual(bad.tree.children.map(n => n.type), ['text', 'heading'])
  })
}
