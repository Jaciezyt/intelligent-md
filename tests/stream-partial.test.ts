import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@intelligent-md/parser'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'

const text = { type: 'string', maxLength: 200 } as const
const title = { ...text, minLength: 1, required: true } as const
const metric = { type: 'object', fields: { label: title, value: title } } as const
const curve = { type: 'object', fields: { expression: title, label: text } } as const

const partialComponents = {
  MetricCard: {
    component: {},
    contract: { content: 'none', props: { title, metrics: { type: 'array', minLength: 1, maxLength: 4, required: true, items: metric }, note: text } },
    preview: 'partial'
  },
  BarChart: {
    component: {},
    contract: {
      content: 'none',
      props: {
        title: text,
        labels: { type: 'array', minLength: 1, required: true, items: title },
        series: { type: 'array', minLength: 1, required: true, items: { type: 'object', fields: { name: title, values: { type: 'array', minLength: 1, items: { type: 'number' }, required: true } } } }
      }
    },
    preview: 'partial'
  },
  Plot: {
    component: {},
    contract: { content: 'none', props: { title: text, curves: { type: 'array', minLength: 1, required: true, items: curve } } },
    preview: { partial: true, atomic: ['curves.expression'] }
  },
  Photo: {
    component: {},
    skeleton: true,
    contract: {
      content: 'none',
      props: {
        src: { type: 'enum', values: ['wing400'], required: true },
        alt: text,
        nested: { type: 'object', fields: { series: { type: 'array', items: { type: 'object', fields: { values: { type: 'array', items: { type: 'number' } } } } } } }
      }
    },
    preview: { partial: true, require: ['src'] }
  },
  Check: {
    component: {},
    preview: false,
    skeleton: true,
    contract: {
      content: 'inline',
      props: { checked: { type: 'boolean', default: false } },
      model: { prop: 'checked', event: 'change' },
      events: { change: { type: 'boolean' } }
    }
  },
  LiveCheck: {
    component: {},
    contract: {
      content: 'inline',
      props: { checked: { type: 'boolean', default: false } },
      model: { prop: 'checked', event: 'change' },
      events: { change: { type: 'boolean' } }
    }
  },
  LiveProgress: {
    component: {},
    preview: { partial: true, require: ['label'] },
    contract: {
      content: 'none',
      props: {
        label: text,
        value: { type: 'number', min: 0, max: 100, default: 0 },
        min: { type: 'number', default: 0 },
        max: { type: 'number', default: 100 }
      },
      model: { prop: 'value', event: 'change' },
      events: { change: { type: 'number', min: 0, max: 100 } }
    }
  },
  Badge: {
    component: {},
    contract: { content: 'inline', props: { label: title } },
    preview: 'partial'
  },
  FeatureCard: {
    component: {},
    skeleton: true,
    contract: { content: 'none', props: { title, image: { type: 'enum', values: ['cover'], required: true }, description: text } },
    services: ['media.resolve'],
    requires: { props: { image: ['media.resolve'] } }
  }
} satisfies Record<string, Registration>

test('partial preview & skeleton validation stays private to the host', () => {
  const base = partialComponents.Plot
  for (const bad of [
    { ...base, services: ['data'] },
    { ...base, preview: { partial: true, atomic: ['missing'] } },
    { ...base, preview: { partial: true, atomic: ['curves.missing'] } },
    { ...base, preview: { partial: true, atomic: [''] } },
    { ...base, preview: { partial: true, require: ['missing'] } },
    { ...base, preview: { partial: true, require: ['curves.missing'] } },
    { ...base, skeleton: 123 }
  ]) assert.throws(() => createIntelligentMD({ components: { Plot: bad as Registration } }), /preview|skeleton/)

  const runtime = createIntelligentMD({
    components: partialComponents,
    services: { 'media.resolve': () => ({ src: '/a.jpg', alt: 'a' }) }
  })
  assert.doesNotMatch(JSON.stringify(runtime.contracts), /skeleton/)
  assert.doesNotMatch(runtime.generatePrompt({ format: 'mdx' }), /preview|skeleton|atomic|"require":/)
})

for (const format of ['mdx', 'mdc'] as const) {
  const mdx = format === 'mdx'
  const runtime = createIntelligentMD({
    components: partialComponents,
    services: { 'media.resolve': () => ({ src: '/a.jpg', alt: 'a' }) }
  })
  const run = (source: string, final = false, recoverDisplayProps = false) =>
    parse({ source, final, format, catalog: runtime.contracts, recoverDisplayProps })

  test(format + ' partial preview streams out-of-order props, partial strings, math safety, and delimited numbers', () => {
    const startTag = mdx ? '<MetricCard' : '::metric-card'
    // Unconfirmed tag name must not mount prematurely.
    assert.deepEqual(run(startTag).tree.children, [])
    const opened = run(mdx ? '<MetricCard ' : '::metric-card{')
    assert.equal(opened.tree.children.length, 1)
    const shell = opened.tree.children[0]
    assert.ok(shell.type === 'component' && shell.streaming === true)
    assert.deepEqual(shell.props, {})

    // Out-of-order: metrics before required title, plus partial value with emoji & unclosed TeX.
    const partialMetric = mdx
      ? '<MetricCard metrics={[{"label":"有息负债 😀","value":"3,488 令 $\\\\frac{1'
      : '::metric-card{:metrics=\'[{"label":"有息负债 😀","value":"3,488 令 $\\\\frac{1'
    const frame1 = run(partialMetric)
    const node1 = frame1.tree.children[0]
    assert.ok(node1.type === 'component' && node1.streaming === true)
    assert.deepEqual(node1.props, { metrics: [{ label: '有息负债 😀', value: '3,488 令 ' }] })

    // Unclosed plain string trims unclosed \(...\) math; recovered single-backslash TeX (\Delta / \frac) works.
    const partialTitle = run(mdx ? String.raw`<MetricCard title="判别式 \(\Delta` : String.raw`::metric-card{title="判别式 \(\Delta`, false, true)
    assert.ok(partialTitle.tree.children[0].type === 'component')
    assert.deepEqual(partialTitle.tree.children[0].props, { title: '判别式 ' })

    const recoveredDelta = run(mdx
      ? String.raw`<MetricCard title="判别式 \(\Delta\)" metrics={[{"label":"$\Delta>0$，再看 $\Delta`
      : String.raw`::metric-card{title="判别式 \(\Delta\)" :metrics='[{"label":"$\Delta>0$，再看 $\Delta`,
    false, true)
    const rDelta = recoveredDelta.tree.children[0]
    assert.ok(rDelta.type === 'component')
    assert.deepEqual(rDelta.props, { title: '判别式 $\\Delta$', metrics: [{ label: '$\\Delta>0$，再看 ' }] })
    const recoveredFrac = run(mdx
      ? String.raw`<MetricCard metrics={[{"label":"$\Delta>0$","value":"数值 $\frac{1`
      : String.raw`::metric-card{:metrics='[{"label":"$\Delta>0$","value":"数值 $\frac{1`,
    false, true)
    const rFrac = recoveredFrac.tree.children[0]
    assert.ok(rFrac.type === 'component')
    assert.deepEqual(rFrac.props, { metrics: [{ label: '$\\Delta>0$', value: '数值 ' }] })

    // BarChart numbers stay withheld while touching EOF, then stream as soon as delimited.
    const barHalf = mdx
      ? '<BarChart series={[{"name":"普通","values":[1.91, 1.8'
      : '::bar-chart{:series=\'[{"name":"普通","values":[1.91, 1.8'
    const b1 = run(barHalf).tree.children[0]
    assert.ok(b1.type === 'component')
    assert.deepEqual(b1.props, { series: [{ name: '普通', values: [1.91] }] })
    const b2 = run(barHalf + '9, ').tree.children[0]
    assert.ok(b2.type === 'component')
    assert.deepEqual(b2.props, { series: [{ name: '普通', values: [1.91, 1.89] }] })

    // Atomic fields stay hidden until closing quote while sibling fields stream.
    const plotHalf = mdx
      ? '<Plot title="正弦曲" curves={[{"expression":"sin('
      : '::plot{title="正弦曲" :curves=\'[{"expression":"sin('
    const p1 = run(plotHalf).tree.children[0]
    assert.ok(p1.type === 'component')
    assert.deepEqual(p1.props, { title: '正弦曲' })
    const p2 = run(plotHalf + 'x)","label":"$y=\\\\sin x$ 曲线').tree.children[0]
    assert.ok(p2.type === 'component')
    // preview.require falls back to placeholder until required paths are present, then streams rest.
    const photoPending = run(mdx ? '<Photo alt="翼尖' : '::photo{alt="翼尖')
    assert.deepEqual(photoPending.tree.children, [])
    assert.equal(photoPending.placeholders.length, 1)
    assert.deepEqual(photoPending.placeholders[0].props, { alt: '翼尖' })
    const photoReady = run(mdx ? '<Photo src="wing400" alt="翼尖小翼' : '::photo{src="wing400" alt="翼尖小翼')
    assert.equal(photoReady.placeholders.length, 0)
    assert.equal(photoReady.tree.children.length, 1)
    assert.ok(photoReady.tree.children[0].type === 'component' && photoReady.tree.children[0].streaming === true)
    assert.deepEqual(photoReady.tree.children[0].props, { src: 'wing400', alt: '翼尖小翼' })

    // Unclosed interactive inline component hides raw markup and emits placeholder until closed.
    const inlineOpen = run(mdx ? '<Check checked={true}>读完第十五章' : '::check{:checked="true"}\n读完第十五章')
    assert.deepEqual(inlineOpen.tree.children, [])
    assert.equal(inlineOpen.placeholders.length, 1)
    assert.equal(inlineOpen.placeholders[0].name, 'Check')
    assert.deepEqual(inlineOpen.placeholders[0].props, { checked: true })
  })

  test(format + ' partial preview rejects invalid complete values, preserves key on close, and streams inline Badge', () => {
    const invalidInputs = mdx
      ? [
        '<MetricCard title={42} ',
        '<MetricCard bind="x" title="表" ',
        '<MetricCard metrics={[{"label":"a","extra":1}]} ',
        '<MetricCard metrics={[{"label":"a","value":"1"},{"label":"b","value":"2"},{"label":"c","value":"3"},{"label":"d","value":"4"},{"label":"e"'
      ]
      : [
        '::metric-card{:title="42" ',
        '::metric-card{bind="x" title="表" ',
        '::metric-card{:metrics=\'[{"label":"a","extra":1}]\' ',
        '::metric-card{:metrics=\'[{"label":"a","value":"1"},{"label":"b","value":"2"},{"label":"c","value":"3"},{"label":"d","value":"4"},{"label":"e"'
      ]
    for (const bad of invalidInputs) {
      const frame = run(bad)
      assert.deepEqual(frame.tree.children, [])
      assert.deepEqual(frame.diagnostics, [])
    }

    // Badge (content: inline) streams label during opening tag and slot before closing, with stable key.
    const session = runtime.open({ format, documentId: 'badge' })
    const chunks = mdx
      ? ['<Badge ', 'label="形式', '化验证">\n', '把论证写成', '证明\n</Badge>']
      : ['::badge{', 'label="形式', '化验证"}\n', '把论证写成', '证明\n::\n']
    session.append(chunks[0])
    session.flush()
    const key = session.getSnapshot().nodes['root.children[0]']?.key
    assert.ok(key)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].streaming, true)
    session.append(chunks[1])
    session.flush()
    assert.equal(session.getSnapshot().nodes['root.children[0]'].key, key)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].props.label, '形式')
    session.append(chunks[2] + chunks[3])
    session.flush()
    assert.equal(session.getSnapshot().nodes['root.children[0]'].key, key)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].streaming, undefined)
    assert.match(JSON.stringify(session.getSnapshot().tree), /把论证写成/)
    session.append(chunks[4])
    session.finish()
    assert.equal(session.getSnapshot().nodes['root.children[0]'].key, key)
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    session.dispose()
  })

  test(format + ' service components emit positioned placeholders without mounting or calling services and respect permissions', () => {
    let calls = 0
    let allowed = true
    const rt = createIntelligentMD({
      components: partialComponents,
      services: {
        'media.resolve': () => {
          calls++
          return { src: '/a.jpg', alt: 'a' }
        }
      },
      authorize: () => allowed
    })
    const session = rt.open({ format, documentId: 'skel' })
    const start = mdx
      ? '<Stack>\n前文\n<FeatureCard id="f1" image="cover" title="千禧年'
      : '::stack\n前文\n:::feature-card{id="f1" image="cover" title="千禧年'
    session.append(start)
    session.flush()
    const s1 = session.getSnapshot()
    assert.equal(calls, 0)
    assert.equal(Object.keys(s1.nodes).length, 1) // Only Stack
    assert.equal(s1.placeholders.length, 1)
    assert.equal(s1.placeholders[0].name, 'FeatureCard')
    assert.equal(s1.placeholders[0].parent, 'root.children[0]')
    assert.equal(s1.placeholders[0].index, 1)
    assert.deepEqual(s1.placeholders[0].props, { image: 'cover', title: '千禧年' })

    // Revoking permission strips requires.props from placeholder too.
    allowed = false
    rt.refreshPermissions()
    assert.deepEqual(session.getSnapshot().placeholders[0].props, { title: '千禧年' })
    allowed = true
    rt.refreshPermissions()

    // Complete FeatureCard still withheld inside open Stack keeps exact index before trailing text.
    const rest = mdx
      ? '大奖" description="黎曼" />\n后文'
      : '大奖" description="黎曼"}\n:::\n后文'
    session.append(rest)
    session.flush()
    const s2 = session.getSnapshot()
    assert.equal(s2.placeholders.length, 1)
    assert.equal(s2.placeholders[0].index, 1)
    assert.deepEqual(s2.placeholders[0].props, { image: 'cover', title: '千禧年大奖', description: '黎曼' })
    assert.match(JSON.stringify(s2.tree), /后文/)

    // Built-in layouts never emit pending placeholders while their opening tags stream.
    for (const tag of mdx ? ['<Stack ', '<Grid columns={2', '<Row gap="md', '<Box ', '<Spacer size="sm', '<Divider /']
      : ['::stack{gap="md', '::grid{:columns="2', '::row{', '::box{', '::spacer{', '::divider\n']) {
      assert.deepEqual(run(tag).placeholders, [], tag)
    }

    // Closing Stack clears placeholders and mounts FeatureCard.
    session.append(mdx ? '\n</Stack>' : '\n::\n')
    session.finish()
    const s3 = session.getSnapshot()
    assert.equal(s3.placeholders.length, 0)
    assert.equal(s3.nodes['root.children[0].children[1]']?.available, true)
    assert.equal(calls, 0)
    session.dispose()
  })

  test(format + ' model controls with preview stream labels, inline text and binds without premature state writes or INVALID_BINDING flashes', () => {
    const session = runtime.open({ format, documentId: 'live-model' })
    const chunks = mdx
      ? [
        '<LiveProgress label="已',
        '读" bind="reading" min={10} ',
        'value={65} />\n\n',
        '<LiveCheck checked={true} bind="done">\n读完',
        '第十五章\n</LiveCheck>'
      ]
      : [
        '::live-progress{label="已',
        '读" bind="reading" :min="10" ',
        ':value="65"}\n::\n\n',
        '::live-check{:checked="true" bind="done"}\n读完',
        '第十五章\n::\n'
      ]
    session.append(chunks[0])
    session.flush()
    const pKey = session.getSnapshot().nodes['root.children[0]']?.key
    assert.ok(pKey)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].props.label, '已')
    assert.deepEqual(session.getSnapshot().state, {})

    // min={10} arriving before value={65} clamps display value instead of flashing INVALID_BINDING.
    session.append(chunks[1])
    session.flush()
    assert.equal(session.getSnapshot().nodes['root.children[0]'].key, pKey)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].props.label, '已读')
    assert.equal(session.getSnapshot().nodes['root.children[0]'].props.value, 10)
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    assert.deepEqual(session.getSnapshot().state, {})

    session.append(chunks[2])
    session.flush()
    assert.equal(session.getSnapshot().nodes['root.children[0]'].key, pKey)
    assert.equal(session.getSnapshot().nodes['root.children[0]'].props.value, 65)
    assert.equal(session.getSnapshot().state.reading, 65)

    // Inline model control streams text as soon as its opening tag closes.
    session.append(chunks[3])
    session.flush()
    const cKey = session.getSnapshot().nodes['root.children[1]']?.key
    assert.ok(cKey)
    assert.match(JSON.stringify(session.getSnapshot().tree), /读完/)
    session.append(chunks[4])
    session.finish()
    assert.equal(session.getSnapshot().nodes['root.children[1]'].key, cKey)
    assert.equal(session.getSnapshot().state.done, true)
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    session.dispose()

    // Unbound streaming model control accepts incoming value prop when opening tag completes,
    // then preserves subsequent local user edits across later appends.
    const unbound = runtime.open({ format, documentId: 'live-unbound' })
    const uChunks = mdx
      ? ['<LiveProgress label="测试', '覆盖" min={1} ', 'value={96} />', '\n\n后文']
      : ['::live-progress{label="测试', '覆盖" :min="1" ', ':value="96"}\n::\n', '\n后文']
    unbound.append(uChunks[0])
    unbound.flush()
    assert.equal(unbound.getSnapshot().nodes['root.children[0]'].props.value, 0)
    unbound.append(uChunks[1])
    unbound.flush()
    assert.equal(unbound.getSnapshot().nodes['root.children[0]'].props.value, 1)
    assert.deepEqual(unbound.getSnapshot().diagnostics, [])
    unbound.append(uChunks[2])
    unbound.flush()
    const settled = unbound.getSnapshot().nodes['root.children[0]']
    assert.equal(settled.props.value, 96)
    assert.equal(settled.streaming, undefined)
    assert.deepEqual(unbound.getSnapshot().diagnostics, [])
    const ctx = unbound.connect(settled.key, settled.version)
    assert.equal(ctx.emit('change', 80), true)
    unbound.append(uChunks[3])
    unbound.finish()
    assert.equal(unbound.getSnapshot().nodes['root.children[0]'].props.value, 80)
    unbound.dispose()
  })
}
