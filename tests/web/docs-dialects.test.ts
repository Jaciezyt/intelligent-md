import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveDialects } from '@intelligent-md/core'
import { parse, serialize } from '@intelligent-md/parser'
import { parseCodeMeta } from '@intelligent-md/preset-astra/code-block'
import { createIntelligentMD, definePreset } from '@intelligent-md/runtime'

test('resolveDialects defaults to pure CommonMark/GFM (codeMeta on, all other dialects off)', () => {
  assert.deepEqual(resolveDialects(), {
    githubAlerts: false,
    obsidianCallouts: false,
    containers: false,
    mkdocs: false,
    boldCallouts: false,
    kbd: false,
    mark: false,
    codeMeta: true
  })
  assert.equal(resolveDialects(false).codeMeta, false)
  assert.equal(resolveDialects(true).obsidianCallouts, true)
  assert.equal(resolveDialects(true).mkdocs, true)
  assert.deepEqual(resolveDialects({ githubAlerts: true, kbd: true }), {
    githubAlerts: true,
    obsidianCallouts: false,
    containers: false,
    mkdocs: false,
    boldCallouts: false,
    kbd: true,
    mark: false,
    codeMeta: true
  })
})

test('parser defaults keep blockquotes, containers, kbd and mark literal when dialects is omitted or false', () => {
  const source = [
    '> [!NOTE]',
    '> Hello <kbd>⌘K</kbd> ==marked==',
    '',
    ':::tip Custom',
    'Body',
    ':::',
    '',
    '```tsx title="app.tsx" {1,3-4} live',
    'const x = 1',
    '```'
  ].join('\n')

  const defaultParsed = parse({ source, format: 'mdx', catalog: [], final: true })
  assert.equal(defaultParsed.tree.children[0].type, 'blockquote')
  assert.equal(defaultParsed.tree.children[1].type, 'paragraph')
  const codeNode = defaultParsed.tree.children[2]
  assert.equal(codeNode.type, 'code')
  assert.equal(codeNode.meta, 'title="app.tsx" {1,3-4} live')

  const allOff = parse({ source, format: 'mdx', catalog: [], final: true, dialects: false })
  const codeOff = allOff.tree.children[2]
  assert.equal(codeOff.type, 'code')
  assert.equal('meta' in codeOff, false)
})

test('granular dialect toggles isolate githubAlerts from obsidianCallouts, containers, mkdocs, boldCallouts, kbd and mark', () => {
  const sample = [
    '> [!NOTE]',
    '> GitHub note',
    '',
    '> [!tldr]- Collapsed summary',
    '> Obsidian only',
    '',
    '> **Tip:** Classic bold callout',
    '',
    ':::warning Watch out',
    'Container body',
    ':::',
    '',
    '??? bug "MkDocs Bug"',
    '    Indented body',
    '',
    'Press <kbd>Enter</kbd> to ==highlight== `==literal==`.'
  ].join('\n')

  const githubOnly = parse({ source: sample, format: 'mdx', catalog: [], final: true, dialects: { githubAlerts: true } })
  assert.equal(githubOnly.tree.children[0].type, 'callout')
  assert.equal(githubOnly.tree.children[0].dialect, 'github')
  assert.equal(githubOnly.tree.children[1].type, 'blockquote')
  assert.equal(githubOnly.tree.children[2].type, 'blockquote')
  assert.equal(githubOnly.tree.children[3].type, 'paragraph')

  const allOn = parse({ source: sample, format: 'mdx', catalog: [], final: true, dialects: true })
  const [gh, obs, bold, cont, mk, para] = allOn.tree.children
  assert.equal(gh.type, 'callout')
  assert.equal(gh.kind, 'note')
  assert.equal(obs.type, 'callout')
  assert.equal(obs.kind, 'abstract')
  assert.equal(obs.foldable, 'collapsed')
  assert.equal(obs.title, 'Collapsed summary')
  assert.equal(bold.type, 'callout')
  assert.equal(bold.kind, 'tip')
  assert.equal(bold.dialect, 'bold')
  assert.equal(cont.type, 'callout')
  assert.equal(cont.kind, 'warning')
  assert.equal(cont.dialect, 'container')
  assert.equal(mk.type, 'callout')
  assert.equal(mk.kind, 'bug')
  assert.equal(mk.foldable, 'collapsed')
  assert.equal(mk.title, 'MkDocs Bug')
  assert.equal(para.type, 'paragraph')
  assert.ok(para.children.some(n => n.type === 'kbd' && n.value === 'Enter'))
  assert.ok(para.children.some(n => n.type === 'mark'))
  assert.ok(para.children.some(n => n.type === 'inlineCode' && n.value === '==literal=='))

  const exported = serialize(allOn.tree, { format: 'mdx', catalog: [] })
  assert.match(exported, /^> \[!ABSTRACT\]- Collapsed summary/m)
  assert.match(exported, /<kbd>Enter<\/kbd>/)
  assert.match(exported, /<mark>highlight<\/mark>/)
})

test('containers dialect never interferes with MDC component nesting and preserves exact component UTF-16 ranges', () => {
  const mdcSource = ':::card{title="A"}\n::slider{label="Zoom"}\n::\n:::'
  const runtime = createIntelligentMD({
    components: { Card: 'div', Slider: 'input' },
    dialects: true
  })
  const mdcSession = runtime.open({ format: 'mdc', documentId: 'mdc-1' })
  mdcSession.append(mdcSource)
  mdcSession.finish()
  assert.equal(mdcSession.getSnapshot().tree.children[0].type, 'component')
  mdcSession.dispose()

  const mdxSource = ':::tip Notice\nHello\n:::\n\n<Slider label="Zoom" value={10} />'
  const parsed = parse({
    source: mdxSource,
    format: 'mdx',
    catalog: runtime.contracts,
    final: true,
    dialects: true
  })
  const sliderRange = parsed.ranges.get('root.children[1]')!
  assert.equal(mdxSource.slice(sliderRange.start, sliderRange.end), '<Slider label="Zoom" value={10} />')
})

test('runtime, preset, and per-session dialects options merge with session override winning', () => {
  const basePreset = definePreset(() => ({
    name: 'test-dialects',
    dialects: { githubAlerts: true }
  }))
  const runtime = createIntelligentMD({
    presets: [basePreset()],
    components: {}
  })

  const inherited = runtime.open({ format: 'mdx', documentId: 's1' })
  inherited.append('> [!TIP]\n> Inherited from preset')
  inherited.finish()
  assert.equal(inherited.getSnapshot().tree.children[0].type, 'callout')
  inherited.dispose()

  const disabled = runtime.open({ format: 'mdx', documentId: 's2', dialects: false })
  disabled.append('> [!TIP]\n> Disabled per session')
  disabled.finish()
  assert.equal(disabled.getSnapshot().tree.children[0].type, 'blockquote')
  disabled.dispose()
})

test('parseCodeMeta parses title, filename, bracket name, line highlights, wrap and live flags', () => {
  assert.deepEqual(parseCodeMeta('title="runtime.ts" {2,4-6} wrap'), {
    filename: 'runtime.ts',
    highlightLines: [2, 4, 5, 6],
    wrap: true
  })
  assert.deepEqual(parseCodeMeta('[demo.mdx] live stream no-line-numbers'), {
    filename: 'demo.mdx',
    live: true,
    stream: true,
    showLineNumbers: false
  })
  assert.deepEqual(parseCodeMeta("filename='post.mdc' {10-8}"), {
    filename: 'post.mdc',
    highlightLines: [8, 9, 10]
  })
})
