import assert from 'node:assert/strict'
import test, { after, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import type { Registration, Session } from '@intelligent-md/runtime'

const { window } = new JSDOM('<!doctype html><body></body>')
const { document, Element, HTMLElement, SVGElement, Node, Event } = window
Object.assign(globalThis, { window, document, Element, HTMLElement, SVGElement, Node, Event })
after(() => window.close())

const { createApp, defineComponent, h, nextTick, onMounted, ref } = await import('vue')
const { IntelligentMarkdown, useInstanceContext, useStreaming } = await import('../../packages/vue/src/index.ts')
const { createIntelligentMD } = await import('../../packages/runtime/src/index.ts')

function mountView(t: TestContext, session: Session, extra?: Record<string, unknown>) {
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({ render: () => h(IntelligentMarkdown, { session, ...extra }) })
  t.after(() => {
    if (root.isConnected) app.unmount()
    root.remove()
    session.dispose()
  })
  app.mount(root)
  return root
}

test('useStreaming stays reactive without remounting across partial -> complete', async t => {
  let mounts = 0
  const Card = defineComponent({
    props: { title: String, note: String },
    setup(props) {
      mounts++
      const streaming = useStreaming()
      return () => h('section', { 'data-live': streaming.value ? 'yes' : 'no' }, [
        h('h3', props.title || 'skel'),
        props.note && h('p', props.note)
      ])
    }
  })
  const runtime = createIntelligentMD({
    components: {
      Info: {
        component: Card,
        contract: { content: 'none', props: { title: { type: 'string', required: true }, note: { type: 'string' } } },
        preview: 'partial'
      }
    }
  })
  const session = runtime.open({ format: 'mdx', documentId: 'live' })
  const root = mountView(t, session)

  session.append('<Info ')
  session.flush()
  await nextTick()
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('[data-imd-component=Info]')?.hasAttribute('data-imd-streaming'), true)
  assert.equal(root.querySelector('section')?.getAttribute('data-live'), 'yes')
  assert.equal(root.querySelector('h3')?.textContent, 'skel')

  session.append('title="测试标题" note="补充')
  session.flush()
  await nextTick()
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('h3')?.textContent, '测试标题')
  assert.equal(root.querySelector('p')?.textContent, '补充')

  session.append('内容" />')
  session.finish()
  await nextTick()
  assert.equal(mounts, 1)
  assert.equal(root.querySelector('[data-imd-component=Info]')?.hasAttribute('data-imd-streaming'), false)
  assert.equal(root.querySelector('section')?.getAttribute('data-live'), 'no')
  assert.equal(root.querySelector('p')?.textContent, '补充内容')
})

test('component skeletons render in place with zero premature service calls and support runtime swap', async t => {
  let mediaCalls = 0
  const FeatureCardSkeleton = defineComponent({
    props: { title: String, description: String },
    setup: p => () => h('div', { class: 'imd-feature' }, [
      h('strong', p.title),
      h('div', p.description)
    ])
  })
  const FeatureCard: Registration = {
    contract: {
      content: 'none',
      props: {
        title: { type: 'string', required: true },
        image: { type: 'enum', values: ['cover'], required: true },
        description: { type: 'string' }
      }
    },
    services: ['media.resolve'],
    requires: { props: { image: ['media.resolve'] } },
    skeleton: FeatureCardSkeleton,
    component: defineComponent({
      props: { title: String, image: String, description: String },
      setup(p) {
        const ctx = useInstanceContext()
        const src = ref('')
        onMounted(() => {
          void ctx.call('media.resolve', p.image ?? '', { signal: new AbortController().signal }).then(res => {
            src.value = (res as { src: string }).src
          })
        })
        return () => h('div', { class: 'imd-feature' }, [
          src.value && h('img', { src: src.value }),
          h('strong', p.title),
          h('div', p.description)
        ])
      }
    })
  }
  const runtime = createIntelligentMD({
    components: { FeatureCard },
    services: {
      'media.resolve': () => {
        mediaCalls++
        return { src: '/cover.jpg', alt: '封面' }
      }
    }
  })
  const session = runtime.open({ format: 'mdx', documentId: 's' })
  const root = mountView(t, session)

  session.append('<Stack>\n<FeatureCard image="cover" title="千禧年" description="黎曼猜想')
  session.flush()
  await nextTick()
  assert.equal(mediaCalls, 0)
  const pending = root.querySelector('[data-imd-component=FeatureCard][data-imd-pending]')
  assert.ok(pending)
  assert.equal(pending.querySelector('strong')?.textContent, '千禧年')
  assert.match(pending.textContent ?? '', /黎曼猜想/)
  assert.equal(root.querySelector('img'), null)

  // Hot-swapping skeleton does not break contract equality.
  const altSkeleton = defineComponent({
    props: { title: String },
    setup: p => () => h('div', { class: 'custom-skel' }, 'ALT:' + (p.title ?? ''))
  })
  runtime.replaceComponents({
    FeatureCard: { ...FeatureCard, skeleton: altSkeleton }
  })
  await nextTick()
  assert.equal(root.querySelector('.custom-skel')?.textContent, 'ALT:千禧年')
  assert.equal(mediaCalls, 0)

  session.append('" />\n</Stack>')
  session.finish()
  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 10))
  await nextTick()
  assert.equal(root.querySelector('[data-imd-pending]'), null)
  assert.equal(mediaCalls, 1)
  assert.equal(root.querySelector('img')?.getAttribute('src'), '/cover.jpg')
})

test('renderer skeleton prop activates default skeleton only when opted in and never mounts target', async t => {
  let mounted = 0
  const Widget: Registration = {
    contract: { content: 'none', props: { place: { type: 'string' } } },
    services: ['geo'],
    component: defineComponent({
      props: { place: String },
      setup(p) {
        const ctx = useInstanceContext()
        onMounted(() => {
          mounted++
          void ctx.call('geo', p.place ?? '', { signal: new AbortController().signal })
        })
        return () => h('p', p.place)
      }
    })
  }
  const runtime = createIntelligentMD({ components: { Widget }, services: { geo: () => 'ok' } })

  const sOff = runtime.open({ format: 'mdx', documentId: 'off' })
  const rOff = mountView(t, sOff)
  sOff.append('<Widget place="杭州')
  sOff.flush()
  await nextTick()
  assert.equal(rOff.querySelector('[data-imd-pending]'), null)
  assert.equal(mounted, 0)

  const sOn = runtime.open({ format: 'mdx', documentId: 'on' })
  const rOn = mountView(t, sOn, { skeleton: true, messages: { loading: (name: string) => 'Loading ' + name + '...' } })
  sOn.append('<Widget place="杭州')
  sOn.flush()
  await nextTick()
  const skel = rOn.querySelector('[data-imd-component=Widget][data-imd-pending] .imd-skeleton')
  assert.ok(skel)
  assert.equal(skel.getAttribute('aria-label'), 'Loading Widget...')
  assert.equal(mounted, 0)

  // Built-in layouts never render default skeletons even when renderer skeleton is enabled.
  const sLayout = runtime.open({ format: 'mdx', documentId: 'layout' })
  const rLayout = mountView(t, sLayout, { skeleton: true })
  sLayout.append('<Stack gap="md')
  sLayout.flush()
  await nextTick()
  assert.equal(rLayout.querySelector('[data-imd-pending]'), null)

  // Explicit skeleton: false opts out of renderer-level skeleton.
  const rtOptOut = createIntelligentMD({ components: { Widget: { ...Widget, skeleton: false } }, services: { geo: () => 'ok' } })
  const sOptOut = rtOptOut.open({ format: 'mdx', documentId: 'opt-out' })
  const rOptOut = mountView(t, sOptOut, { skeleton: true })
  sOptOut.append('<Widget place="杭州')
  sOptOut.flush()
  await nextTick()
  assert.equal(rOptOut.querySelector('[data-imd-pending]'), null)
  assert.equal(mounted, 0)
})
