import assert from 'node:assert/strict'
import test from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { presetFunctionPlot } from '@intelligent-md/function-plot'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import {
  NuxtStyledTable,
  NuxtTimelineItemView,
  NuxtTimelineView,
  presetNuxtUI
} from '@intelligent-md/preset-nuxt-ui'
import { createTag } from '../../playground/tag.ts'

test('presetNuxtUI aligns all 14 portable contracts with official presets and scopes options cleanly', () => {
  const nuxt = createIntelligentMD({ presets: [presetNuxtUI()] })
  const astra = createIntelligentMD({ presets: [presetAstra({ exclude: ['CodeBlock'] })] })
  const element = createIntelligentMD({ presets: [presetElementPlus({ exclude: ['Image'] })] })
  assert.equal(nuxt.contracts.length, 14)
  for (const format of ['mdx', 'mdc'] as const) {
    const nuxtSchema = JSON.parse(nuxt.generatePrompt({ format })).components
    assert.deepEqual(nuxtSchema, JSON.parse(astra.generatePrompt({ format })).components)
    assert.deepEqual(nuxtSchema, JSON.parse(element.generatePrompt({ format })).components)
  }

  const base = presetNuxtUI()
  assert.equal(base.layouts, false)
  assert.equal(base.components!.Slider.skeleton, undefined)
  assert.equal(base.components!.Button.contract.props.block, undefined)
  assert.equal(base.markdown?.hr, 'Divider')
  assert.equal(base.markdown?.img, undefined)
  assert.ok(base.markdown?.table && base.markdown.checkbox)
  assert.equal(presetNuxtUI({ markdown: false }).markdown, undefined)
  assert.equal(presetNuxtUI({ markdown: { table: false } }).markdown?.table, false)
  assert.equal(presetNuxtUI({ table: false }).markdown?.table, undefined)
  assert.equal(presetNuxtUI({ exclude: ['Divider'] }).markdown?.hr, undefined)

  const scoped = presetNuxtUI({
    prefix: 'Ui',
    include: ['Button', 'Divider', 'Slider'],
    optional: ['nativeProps'],
    layouts: true,
    dialects: { githubAlerts: true },
    skeletons: true,
    table: 'styled'
  })
  assert.deepEqual(Object.keys(scoped.components!).sort(), ['UiButton', 'UiDivider', 'UiSlider'])
  assert.equal(scoped.markdown?.hr, 'UiDivider')
  assert.equal(scoped.markdown?.table, NuxtStyledTable)
  assert.equal(scoped.layouts, true)
  assert.deepEqual(scoped.dialects, { githubAlerts: true })
  assert.ok(scoped.components!.UiSlider.skeleton)
  assert.ok(scoped.components!.UiButton.contract.props.block)
  assert.ok(scoped.components!.UiSlider.contract.props.tooltip)
})

test('presetNuxtUI gates optional groups independently and enables all with optional: true', () => {
  const defaults = Object.keys(presetNuxtUI().components!)
  const extras = (components: object) => Object.keys(components).filter(name => !defaults.includes(name)).sort()
  const groups = {
    rate: ['Rate'],
    timeline: ['Timeline', 'TimelineItem'],
    nativeProps: []
  }
  for (const feature of Object.keys(groups) as (keyof typeof groups)[]) {
    assert.deepEqual(extras(presetNuxtUI({ optional: [feature] }).components!), groups[feature])
  }
  assert.deepEqual(extras(presetNuxtUI({ optional: true }).components!), Object.values(groups).flat().sort())
})

test('presetNuxtUI waits for complete Select options and renders custom skeletons during streaming', async () => {
  const runtime = createIntelligentMD({
    presets: [presetNuxtUI({ skeletons: true, labels: { loadingInput: '加载选择框' } })]
  })
  for (const format of ['mdx', 'mdc'] as const) {
    const tag = createTag(format)
    const options = [{ label: '杭州', value: 'hz' }]
    const source = tag('Select', { label: '城市', bind: 'city', options })
    const split = source.indexOf('杭州')
    const session = runtime.open({ format, documentId: 'nuxt-select-' + format })
    session.append(source.slice(0, split))
    session.flush()
    assert.deepEqual(session.getSnapshot().nodes, {})
    assert.deepEqual(session.getSnapshot().state, {})
    const html = await renderToString(createSSRApp({ render: () => h(IntelligentMarkdown, { session }) }))
    assert.match(html, /data-imd-pending/)
    assert.match(html, /aria-label="加载选择框"/)
    assert.match(html, /imd-nuxt-skel-input/)
    session.append(source.slice(split))
    session.finish()
    assert.deepEqual(session.getSnapshot().diagnostics, [])
    assert.deepEqual(session.getSnapshot().state, { city: '' })
    session.dispose()
  }
})

test('presetNuxtUI renders Timeline, NuxtStyledTable and exposes kit UI & MDC blog routes cleanly', async () => {
  const runtime = createIntelligentMD({
    presets: [presetNuxtUI({ optional: ['timeline'], table: 'styled' })]
  })
  const session = runtime.open({ format: 'mdc', documentId: 'nuxt-ssr' })
  session.append([
    '| 列 | 值 |',
    '| :--- | ---: |',
    '| **速度** | `99` |',
    '',
    ':::timeline',
    '',
    '::timeline-item{timestamp="Day 1" tone="success" :hollow="true"}',
    '完成初始化',
    '::',
    '',
    '::timeline-item{timestamp="Day 2" tone="primary"}',
    '发布上线',
    '::',
    '',
    ':::'
  ].join('\n'))
  session.finish()
  assert.deepEqual(session.getSnapshot().diagnostics, [])

  const html = await renderToString(createSSRApp({ render: () => h(IntelligentMarkdown, { session }) }))
  assert.match(html, /class="imd-nuxt-table"/)
  assert.match(html, /<strong>速度<\/strong>/)
  assert.match(html, /<code>99<\/code>/)
  assert.match(html, /class="imd-nuxt-timeline"/)
  assert.match(html, /data-tone="success"/)
  assert.match(html, /data-hollow/)
  assert.match(html, /Day 1/)
  assert.match(html, /完成初始化/)
  session.dispose()

  const timelineHtml = await renderToString(createSSRApp({
    render: () => h(NuxtTimelineView, null, {
      default: () => [h(NuxtTimelineItemView, { timestamp: 'T1', tone: 'warning' }, { default: () => 'Check' })]
    })
  }))
  assert.match(timelineHtml, /data-tone="warning"/)

  const blog = createMDCBlog({ presets: [presetNuxtUI({ optional: true, table: 'styled' })] })
  for (const name of ['Card', 'card', 'Toggle', 'toggle', 'Rate', 'rate', 'Timeline', 'timeline', 'ProseHr', 'ProseTable']) {
    assert.ok(blog.components[name], name)
  }
  const proseTableHtml = await renderToString(createSSRApp({
    render: () => h(blog.components.ProseTable, null, {
      default: () => [
        h('thead', [h('tr', [h('th', 'A')])]),
        h('tbody', [h('tr', [h('td', [h('strong', 'B')])])])
      ]
    })
  }))
  assert.match(proseTableHtml, /imd-nuxt-table/)
  assert.match(proseTableHtml, /<strong>B<\/strong>/)

  // Private ui provides all controls required by presetFunctionPlot even when excluded from contracts.
  const plotRuntime = createIntelligentMD({
    presets: [presetNuxtUI({ exclude: ['Slider', 'NumberField', 'Button'] }), presetFunctionPlot()]
  })
  assert.ok(plotRuntime.ui?.Text && plotRuntime.ui?.Slider && plotRuntime.ui?.NumberField && plotRuntime.ui?.Button)
  assert.equal(plotRuntime.contracts.some(c => c.name === 'Slider'), false)
  assert.ok(plotRuntime.contracts.some(c => c.name === 'FunctionPlot'))
})
