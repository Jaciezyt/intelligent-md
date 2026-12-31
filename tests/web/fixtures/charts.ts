import { createElement as rh } from 'react'
import { createRoot } from 'react-dom/client'
import { createApp, h as vh } from 'vue'
import { createIntelligentMD, type Session } from '@intelligent-md/runtime'
import { IntelligentMarkdown as ReactMarkdown } from '@intelligent-md/react'
import { IntelligentMarkdown as VueMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import { presetElementPlusCharts } from '@intelligent-md/preset-element-plus/charts'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetAntDesignCharts } from '@intelligent-md/preset-ant-design/charts'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'
import { presetNuxtUICharts } from '@intelligent-md/preset-nuxt-ui/charts'

const query = new URLSearchParams(location.search)
const library = query.get('preset') ?? 'element'
const format = query.get('format') === 'mdc' ? 'mdc' : 'mdx'

async function start() {
  const main = document.querySelector('main')!
  const editor = document.createElement('textarea')
  editor.setAttribute('aria-label', '图表源码')
  const host = document.createElement('div')
  host.id = 'preview'

  let mount: (session: Session) => () => void
  let runtime: ReturnType<typeof createIntelligentMD>

  if (library === 'ant-design') {
    await import('@intelligent-md/preset-ant-design/style.css')
    runtime = createIntelligentMD({
      presets: [presetAntDesign(), presetAntDesignCharts({ skeletons: true })]
    })
    mount = session => {
      const root = createRoot(host)
      root.render(rh(ReactMarkdown, { session }))
      return () => root.unmount()
    }
  } else if (library === 'nuxt-ui') {
    const [{ default: ui }, { default: UApp }] = await Promise.all([
      import('@nuxt/ui/vue-plugin'),
      import('@nuxt/ui/components/App.vue'),
      import('./nuxt.css'),
      import('@intelligent-md/preset-nuxt-ui/style.css')
    ])
    runtime = createIntelligentMD({
      presets: [presetNuxtUI(), presetNuxtUICharts({ skeletons: true })]
    })
    mount = session => {
      const app = createApp({
        render: () => vh(UApp, { toaster: null }, { default: () => vh(VueMarkdown, { session }) })
      })
      app.use(ui)
      app.mount(host)
      return () => app.unmount()
    }
  } else {
    await Promise.all([
      import('element-plus/dist/index.css'),
      import('@intelligent-md/preset-element-plus/style.css')
    ])
    runtime = createIntelligentMD({
      presets: [presetElementPlus(), presetElementPlusCharts({ skeletons: true })]
    })
    mount = session => {
      const app = createApp({ render: () => vh(VueMarkdown, { session }) })
      app.mount(host)
      return () => app.unmount()
    }
  }

  let session: Session | undefined
  let unmount: (() => void) | undefined

  function renderSource(source: string, finish = true) {
    unmount?.()
    session?.dispose()
    session = runtime.open({ format, documentId: library + '-charts-' + format })
    session.append(source)
    if (finish) session.finish()
    else session.flush()
    unmount = mount(session)
  }

  editor.addEventListener('input', () => renderSource(editor.value, true))

  const partialButton = document.createElement('button')
  partialButton.id = 'stream-open'
  partialButton.type = 'button'
  partialButton.textContent = 'Stream Open'
  partialButton.addEventListener('click', () => renderSource(editor.value, false))
  main.append(editor, partialButton, host)

  renderSource('', true)
}

void start()
