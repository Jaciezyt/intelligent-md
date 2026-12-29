import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { JSDOM } from 'jsdom'
import { evaluate } from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMdc from 'remark-mdc'
import { createIntelligentMD, type MarkdownTableData } from '@intelligent-md/runtime'

const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost/' })
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  SVGElement: dom.window.SVGElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  IS_REACT_ACT_ENVIRONMENT: true
})
after(() => dom.window.close())

const React = await import('react')
const jsxRuntime = await import('react/jsx-runtime')
const { act, createElement: h } = React
const { createRoot } = await import('react-dom/client')
const { IntelligentMarkdown: ReactMarkdown } = await import('@intelligent-md/react')
const { createMDXBlog } = await import('@intelligent-md/react/blog')

const Vue = await import('vue')
const { IntelligentMarkdown: VueMarkdown } = await import('@intelligent-md/vue')
const { createMDCBlog } = await import('@intelligent-md/vue/blog')

const assets: Record<string, string> = { wing400: '/media/wing400.jpg' }
const sampleMd = [
  '![747 翼尖](wing400)',
  '',
  '<img src="wing400" alt="HTML图" width={320} />',
  '',
  '![外链回退](https://example.com/fallback.png)',
  '',
  '---',
  '',
  '| 机型 | 航程 |',
  '| :--- | ---: |',
  '| 747-400 | 13450 |',
  '| 747-8 | 14320 |',
  '',
  '> 航线提示',
  '',
  '[官方文档](https://example.com/docs)',
  '',
  '```ts',
  'const x = 1',
  '```'
].join('\n')

function ReactDividerV1() {
  return h('div', { 'data-ui-divider': 'v1', role: 'separator' })
}

function ReactDividerV2() {
  return h('div', { 'data-ui-divider': 'v2', role: 'separator' })
}

function ReactAssetImage({ src, alt, width }: { src: string; alt?: string; width?: number }) {
  return h('figure', { 'data-ui-image': src, 'data-width': width ? String(width) : '' }, h('img', { src, alt }))
}

function ReactDataTable({ columns, data }: { columns: readonly string[]; data: readonly Record<string, string>[] }) {
  return h('div', { 'data-ui-table': `${columns.join(',')}|${data.length}` })
}

test('React routes native Markdown hr, img (both ![]() and <img>), table, blockquote, link and code to bound components with hot-swap', t => {
  const imageReg = {
    component: ReactAssetImage,
    contract: {
      content: 'none' as const,
      props: {
        src: { type: 'enum' as const, values: ['wing400'], required: true },
        alt: { type: 'string' as const },
        width: { type: 'number' as const }
      }
    },
    encode: { src: (key: string) => assets[key] }
  }
  const baseComponents = {
    ElDivider: { component: ReactDividerV1, contract: { content: 'none' as const, props: {} } },
    ElImage: imageReg
  }
  const runtime = createIntelligentMD({
    layouts: false,
    components: baseComponents,
    markdown: {
      hr: 'ElDivider',
      img: 'ElImage',
      table: {
        component: ReactDataTable,
        mapProps: raw => {
          const table = raw as MarkdownTableData
          return { columns: table.headers, data: table.records }
        }
      },
      blockquote: ({ children }: { children?: React.ReactNode }) => h('aside', { 'data-ui-quote': 'true' }, children),
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => h('a', { href, 'data-ui-link': 'true' }, children),
      code: ({ lang, code }: { lang?: string; code?: string }) => h('pre', { 'data-ui-code': lang ?? '' }, code)
    }
  })

  const session = runtime.open({ format: 'mdx', documentId: 'rt-react' })
  session.append(sampleMd)
  session.finish()

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    session.dispose()
    host.remove()
  })

  act(() => root.render(h(ReactMarkdown, { session })))
  assert.equal(host.querySelectorAll('[data-ui-image="/media/wing400.jpg"]').length, 2)
  assert.equal(host.querySelectorAll('[data-ui-image="/media/wing400.jpg"]')[1].getAttribute('data-width'), '320')
  assert.equal(host.querySelector('img[src="https://example.com/fallback.png"]')?.getAttribute('alt'), '外链回退')
  assert.ok(host.querySelector('[data-ui-divider="v1"]'))
  assert.equal(host.querySelector('[data-ui-table]')?.getAttribute('data-ui-table'), '机型,航程|2')
  assert.ok(host.querySelector('[data-ui-quote]'))
  assert.ok(host.querySelector('[data-ui-link]'))
  assert.equal(host.querySelector('[data-ui-code]')?.getAttribute('data-ui-code'), 'ts')

  // Hot-swapping ElDivider immediately swaps native `---` renders too.
  act(() => {
    runtime.replaceComponents({
      ...baseComponents,
      ElDivider: { component: ReactDividerV2, contract: { content: 'none' as const, props: {} } }
    })
  })
  assert.ok(host.querySelector('[data-ui-divider="v2"]'))
})

test('React auto-routes host-bound Divider, Image, block Table and exports working MDX blog markdown components', async t => {
  const autoRuntime = createIntelligentMD({
    components: {
      Divider: ReactDividerV1,
      Image: {
        component: ReactAssetImage,
        contract: { content: 'none', props: { src: { type: 'string', required: true }, alt: { type: 'string' }, width: { type: 'number' } } }
      },
      Table: {
        component: ({ children }: { children?: React.ReactNode }) => h('table', { 'data-auto-table': 'true' }, children),
        contract: { content: 'blocks', props: {} }
      }
    }
  })
  const session = autoRuntime.open({ format: 'mdx', documentId: 'auto-react' })
  session.append('![自动图](/pic.png)\n\n---\n\n| A | B |\n|---|---|\n| 1 | 2 |')
  session.finish()
  const exportedMdx = session.export({ format: 'mdx', mode: 'static' })

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  t.after(() => {
    act(() => root.unmount())
    session.dispose()
    host.remove()
  })

  act(() => root.render(h(ReactMarkdown, { session })))
  assert.ok(host.querySelector('[data-ui-divider="v1"]'))
  assert.ok(host.querySelector('[data-ui-image="/pic.png"]'))
  assert.ok(host.querySelector('[data-auto-table="true"]'))

  // Opt-out via renderer `markdown={{ hr: false }}` restores native <hr>.
  act(() => root.render(h(ReactMarkdown, { session, markdown: { hr: false } })))
  assert.equal(host.querySelector('[data-ui-divider="v1"]'), null)
  assert.ok(host.querySelector('hr'))

  // Real @mdx-js/mdx evaluation with createMDXBlog automatically maps hr/img/table!
  const { default: Post } = await evaluate(exportedMdx, { ...jsxRuntime, remarkPlugins: [remarkGfm] })
  const mdxBlog = createMDXBlog({
    components: {
      Divider: ReactDividerV1,
      Image: {
        component: ReactAssetImage,
        contract: { content: 'none', props: { src: { type: 'string', required: true }, alt: { type: 'string' } } }
      },
      Table: {
        component: ({ children }: { children?: React.ReactNode }) => h('table', { 'data-blog-table': 'true' }, children),
        contract: { content: 'blocks', props: {} }
      }
    }
  })
  act(() => root.render(h(Post, { components: mdxBlog.components })))
  assert.ok(host.querySelector('[data-ui-divider="v1"]'))
  assert.ok(host.querySelector('[data-ui-image="/pic.png"]'))
  assert.ok(host.querySelector('[data-blog-table="true"]'))
})

test('Vue routes native Markdown hr, img, table with hot-swap and provides Prose* components in createMDCBlog', async t => {
  const VueDividerV1 = Vue.defineComponent({ name: 'VueDividerV1', setup: () => () => Vue.h('div', { 'data-v-divider': 'v1' }) })
  const VueDividerV2 = Vue.defineComponent({ name: 'VueDividerV2', setup: () => () => Vue.h('div', { 'data-v-divider': 'v2' }) })
  const VueImg = Vue.defineComponent({
    name: 'VueImg',
    props: { src: String, alt: String, width: Number },
    setup: props => () => Vue.h('figure', { 'data-v-img': props.src, 'data-w': props.width ?? '' }, [Vue.h('img', { src: props.src, alt: props.alt })])
  })
  const VueDataTable = Vue.defineComponent({
    name: 'VueDataTable',
    props: { headers: Array, rows: Array },
    setup: props => () => Vue.h('div', { 'data-v-table': `${(props.headers as string[]).join(',')}|${(props.rows as unknown[]).length}` })
  })

  const baseComponents = {
    ElDivider: { component: VueDividerV1, contract: { content: 'none' as const, props: {} } },
    ElImage: {
      component: VueImg,
      contract: { content: 'none' as const, props: { src: { type: 'enum' as const, values: ['wing400'], required: true }, alt: { type: 'string' as const }, width: { type: 'number' as const } } },
      encode: { src: (key: string) => assets[key] }
    }
  }
  const runtime = createIntelligentMD({
    layouts: false,
    components: baseComponents,
    markdown: {
      hr: 'ElDivider',
      img: 'ElImage',
      table: {
        component: VueDataTable,
        mapProps: raw => {
          const table = raw as MarkdownTableData
          return { headers: table.headers, rows: table.rows }
        }
      }
    }
  })

  const session = runtime.open({ format: 'mdc', documentId: 'rt-vue' })
  session.append('![翼尖](wing400){width="320"}\n\n![外链](https://example.com/b.png)\n\n---\n\n| 列A | 列B |\n|---|---|\n| 1 | 2 |')
  session.finish()
  const exportedMdc = session.export({ format: 'mdc', mode: 'static' })

  const host = document.createElement('div')
  document.body.append(host)
  const app = Vue.createApp({ render: () => Vue.h(VueMarkdown, { session }) })
  app.mount(host)
  t.after(() => {
    app.unmount()
    session.dispose()
    host.remove()
  })

  assert.equal(host.querySelector('[data-v-img="/media/wing400.jpg"]')?.getAttribute('data-w'), '320')
  assert.ok(host.querySelector('img[src="https://example.com/b.png"]'))
  assert.ok(host.querySelector('[data-v-divider="v1"]'))
  assert.equal(host.querySelector('[data-v-table]')?.getAttribute('data-v-table'), '列A,列B|1')

  runtime.replaceComponents({
    ...baseComponents,
    ElDivider: { component: VueDividerV2, contract: { content: 'none' as const, props: {} } }
  })
  await Vue.nextTick()
  assert.ok(host.querySelector('[data-v-divider="v2"]'))

  // Verify real remark-mdc parses exported MDC with `{width="320"}` and createMDCBlog exposes ProseHr/ProseImg.
  const proc = unified().use(remarkParse).use(remarkGfm).use(remarkMdc)
  const ast = await proc.run(proc.parse(exportedMdc)) as unknown as { children: Array<{ type: string; children?: Array<{ type: string; attributes?: Record<string, string> }> }> }
  assert.equal(ast.children[0].children?.[0].attributes?.width, '320')

  const mdcBlog = createMDCBlog({
    layouts: false,
    components: baseComponents,
    markdown: { hr: 'ElDivider', img: 'ElImage' }
  })
  assert.ok(mdcBlog.components.ProseHr && mdcBlog.components['prose-hr'])
  assert.ok(mdcBlog.components.ProseImg && mdcBlog.components['prose-img'])
  const blogHost = document.createElement('div')
  document.body.append(blogHost)
  const blogApp = Vue.createApp({
    render: () => Vue.h('div', [
      Vue.h(mdcBlog.components.ProseHr),
      Vue.h(mdcBlog.components.ProseImg, { src: 'wing400', alt: '翼尖', width: 320 }),
      Vue.h(mdcBlog.components.ProseImg, { src: 'https://example.com/b.png', alt: '回退' })
    ])
  })
  blogApp.mount(blogHost)
  t.after(() => {
    blogApp.unmount()
    blogHost.remove()
  })
  assert.ok(blogHost.querySelector('[data-v-divider="v1"]'))
  assert.equal(blogHost.querySelector('[data-v-img="/media/wing400.jpg"]')?.getAttribute('data-w'), '320')
  assert.ok(blogHost.querySelector('img[src="https://example.com/b.png"]'))
})
