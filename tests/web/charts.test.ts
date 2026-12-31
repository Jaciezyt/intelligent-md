import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as rh } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createSSRApp, h as vh } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown as ReactMarkdown } from '@intelligent-md/react'
import { createMDXBlog } from '@intelligent-md/react/blog'
import { IntelligentMarkdown as VueMarkdown } from '@intelligent-md/vue'
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { normalizeCartesianData, normalizePieData } from '../../presets/contract/src/charts.ts'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import {
  buildElementAreaOption,
  buildElementBarOption,
  buildElementLineOption,
  buildElementPieOption,
  presetElementPlusCharts
} from '@intelligent-md/preset-element-plus/charts'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import {
  buildAntAreaConfig,
  buildAntColumnConfig,
  buildAntLineConfig,
  buildAntPieConfig,
  presetAntDesignCharts
} from '@intelligent-md/preset-ant-design/charts'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import {
  buildNuxtCartesianChartProps,
  buildNuxtPieChartProps,
  presetNuxtUICharts
} from '@intelligent-md/preset-nuxt-ui/charts'
import { createTag } from '../../playground/tag.ts'

test('all three chart presets expose identical portable contracts and respect scoping', () => {
  const presets = [presetElementPlusCharts, presetAntDesignCharts, presetNuxtUICharts] as const
  const runtimes = presets.map(factory => createIntelligentMD({ presets: [factory()], layouts: false }))
  for (const runtime of runtimes) {
    assert.deepEqual(runtime.contracts.map(c => c.name).sort(), ['AreaChart', 'BarChart', 'LineChart', 'PieChart'])
  }
  for (const format of ['mdx', 'mdc'] as const) {
    const reference = JSON.parse(runtimes[0].generatePrompt({ format })).components
    for (const runtime of runtimes.slice(1)) {
      assert.deepEqual(JSON.parse(runtime.generatePrompt({ format })).components, reference)
    }
  }

  for (const factory of presets) {
    const scoped = factory({ prefix: 'Viz', include: ['BarChart', 'PieChart'], skeletons: true })
    assert.deepEqual(Object.keys(scoped.components!).sort(), ['VizBarChart', 'VizPieChart'])
    assert.ok(scoped.components!.VizBarChart.skeleton)
    assert.ok(scoped.components!.VizPieChart.skeleton)
    const noSkel = factory({ skeletons: false })
    assert.equal(noSkel.components!.BarChart.skeleton, undefined)
  }
})

test('chart data normalizers sanitize partial streaming payloads and special series names', () => {
  const cartesian = normalizeCartesianData(
    ['Q1', '', 42, 'Q2'],
    [
      { name: 'Q1.Revenue', values: [120, Number.NaN] },
      { name: '__proto__', values: [80, 95, 200] },
      {}
    ]
  )
  assert.deepEqual(cartesian.labels, ['Q1', 'Q2'])
  assert.equal(cartesian.series.length, 2)
  assert.deepEqual(cartesian.categories, [
    { key: 's0', label: 'Q1.Revenue' },
    { key: 's1', label: '__proto__' }
  ])
  assert.deepEqual(cartesian.rows, [
    { __x: 'Q1', s0: 120, s1: 80 },
    { __x: 'Q2', s1: 95 }
  ])
  assert.equal(cartesian.records.length, 3)
  assert.equal(cartesian.showLegend, true)

  const pie = normalizePieData([
    { label: 'Direct', value: 45 },
    { label: 'Negative', value: -5 },
    { label: '', value: 10 },
    { label: 'Search', value: 55 }
  ])
  assert.deepEqual(pie.items, [
    { label: 'Direct', value: 45 },
    { label: 'Search', value: 55 }
  ])
  assert.deepEqual(pie.rows, [
    { __x: 'Direct', value: 45 },
    { __x: 'Search', value: 55 }
  ])
  assert.equal(pie.showLegend, true)
})

test('pure builders emit valid ECharts, Ant Design Charts, and Nuxt UI UChart configurations', () => {
  const sample = {
    title: '月度指标',
    unit: '万',
    labels: ['1月', '2月'],
    series: [
      { name: '收入', values: [10, 20] },
      { name: '成本', values: [6, 11] }
    ],
    stacked: true,
    smooth: true,
    points: true,
    height: 320
  }
  const slices = {
    title: '渠道占比',
    unit: '%',
    items: [
      { label: '自然搜索', value: 60 },
      { label: '社区推荐', value: 40 }
    ],
    donut: true,
    height: 280
  }

  // Element Plus (ECharts)
  const elBar = buildElementBarOption(sample) as { series: Array<{ type: string; stack?: string }>; yAxis: { name: string } }
  assert.equal(elBar.series.length, 2)
  assert.equal(elBar.series[0].type, 'bar')
  assert.equal(elBar.series[0].stack, 'total')
  assert.equal(elBar.yAxis.name, '万')
  const elLine = buildElementLineOption(sample) as { series: Array<{ smooth: boolean; showSymbol: boolean }> }
  assert.equal(elLine.series[0].smooth, true)
  assert.equal(elLine.series[0].showSymbol, true)
  const elArea = buildElementAreaOption(sample) as { series: Array<{ areaStyle: object; stack?: string }> }
  assert.ok(elArea.series[0].areaStyle)
  assert.equal(elArea.series[0].stack, 'total')
  const elPie = buildElementPieOption(slices) as { series: Array<{ radius: unknown }> }
  assert.deepEqual(elPie.series[0].radius, ['46%', '72%'])
  const elFullPie = buildElementPieOption({ ...slices, donut: false }) as { series: Array<{ radius: unknown }> }
  assert.equal(elFullPie.series[0].radius, '70%')

  // Ant Design Charts
  const antGrouped = buildAntColumnConfig({ ...sample, stacked: false })
  assert.equal(antGrouped.group, true)
  assert.equal(antGrouped.stack, undefined)
  const antStacked = buildAntColumnConfig(sample)
  assert.equal(antStacked.stack, true)
  assert.equal(antStacked.group, undefined)
  const antLine = buildAntLineConfig(sample)
  assert.equal(antLine.shapeField, 'smooth')
  assert.ok(antLine.point)
  const antArea = buildAntAreaConfig(sample)
  assert.equal(antArea.stack, true)
  assert.equal(antArea.shapeField, 'smooth')
  const antDonut = buildAntPieConfig(slices)
  assert.equal(antDonut.innerRadius, 0.6)
  assert.equal(buildAntPieConfig({ ...slices, donut: false }).innerRadius, 0)

  // Nuxt UI (UChart / TanStack Charts)
  const nuxtBar = buildNuxtCartesianChartProps('bar', sample)
  assert.equal(nuxtBar.type, 'bar')
  assert.equal(nuxtBar.index, '__x')
  assert.equal(nuxtBar.stacked, true)
  assert.equal(nuxtBar.yLabel, '万')
  assert.deepEqual(nuxtBar.categories, [{ key: 's0', label: '收入' }, { key: 's1', label: '成本' }])
  const nuxtLine = buildNuxtCartesianChartProps('line', sample)
  assert.equal(nuxtLine.curve, 'monotone')
  assert.equal(nuxtLine.points, true)
  const nuxtArea = buildNuxtCartesianChartProps('area', sample)
  assert.equal(nuxtArea.stacked, true)
  assert.equal(nuxtArea.curve, 'monotone')
  const nuxtDonut = buildNuxtPieChartProps(slices)
  assert.equal(nuxtDonut.type, 'donut')
  assert.equal(nuxtDonut.thickness, 28)
  assert.equal(buildNuxtPieChartProps({ ...slices, donut: false }).thickness, 9999)
})

test('chart contracts enforce bounds, stream partial previews, render skeletons, and integrate with blogs', async () => {
  const elRuntime = createIntelligentMD({
    presets: [presetElementPlus(), presetElementPlusCharts({ labels: { loading: '加载图表' } })]
  })
  const antRuntime = createIntelligentMD({
    presets: [presetAntDesign(), presetAntDesignCharts({ skeletons: true, labels: { loading: '加载图表' } })]
  })
  const nuxtRuntime = createIntelligentMD({
    presets: [presetNuxtUI(), presetNuxtUICharts({ skeletons: true, labels: { loading: '加载图表' } })]
  })

  // Validation rejects out-of-range height and negative pie values.
  const invalid = elRuntime.open({ format: 'mdx', documentId: 'invalid-chart' })
  invalid.append('<PieChart items={[{"label":"A","value":-1}]} height={80} />')
  invalid.finish()
  assert.equal(invalid.getSnapshot().diagnostics[0]?.code, 'INVALID_PROP')
  invalid.dispose()

  // Streaming skeleton before required fields arrive, then partial preview once labels & values arrive.
  const tag = createTag('mdx')
  const full = tag('BarChart', {
    title: '季度趋势',
    labels: ['Q1', 'Q2'],
    series: [{ name: '销量', values: [12, 18] }]
  })
  const beforeData = full.indexOf('labels=')
  const midStream = full.indexOf('18')

  const elSession = elRuntime.open({ format: 'mdx', documentId: 'el-chart-stream' })
  elSession.append(full.slice(0, beforeData))
  elSession.flush()
  const elPending = await renderToString(createSSRApp({ render: () => vh(VueMarkdown, { session: elSession }) }))
  assert.match(elPending, /aria-label="加载图表"/)
  elSession.append(full.slice(beforeData, midStream))
  elSession.flush()
  const partialNode = Object.values(elSession.getSnapshot().nodes)[0]
  assert.equal(partialNode?.streaming, true)
  elSession.append(full.slice(midStream))
  elSession.finish()
  assert.deepEqual(elSession.getSnapshot().diagnostics, [])
  elSession.dispose()

  const antSession = antRuntime.open({ format: 'mdx', documentId: 'ant-chart-stream' })
  antSession.append(full.slice(0, beforeData))
  antSession.flush()
  assert.match(renderToStaticMarkup(rh(ReactMarkdown, { session: antSession })), /aria-label="加载图表"/)
  antSession.dispose()

  const nuxtSession = nuxtRuntime.open({ format: 'mdx', documentId: 'nuxt-chart-stream' })
  nuxtSession.append(full.slice(0, beforeData))
  nuxtSession.flush()
  const nuxtPending = await renderToString(createSSRApp({ render: () => vh(VueMarkdown, { session: nuxtSession }) }))
  assert.match(nuxtPending, /aria-label="加载图表"/)
  assert.match(nuxtPending, /imd-nuxt-skel-chart/)
  nuxtSession.dispose()

  // Blog integrations register all 4 chart components cleanly.
  const mdxBlog = createMDXBlog({ presets: [presetAntDesign(), presetAntDesignCharts()] })
  const elBlog = createMDCBlog({ presets: [presetElementPlus(), presetElementPlusCharts()] })
  const nuxtBlog = createMDCBlog({ presets: [presetNuxtUI(), presetNuxtUICharts()] })
  for (const name of ['BarChart', 'LineChart', 'AreaChart', 'PieChart']) {
    assert.ok(mdxBlog.components[name], 'mdx ' + name)
    assert.ok(elBlog.components[name], 'el ' + name)
    assert.ok(nuxtBlog.components[name], 'nuxt ' + name)
  }
})
