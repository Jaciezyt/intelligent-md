import { createElement as rh } from 'react'
import { createRoot } from 'react-dom/client'
import { createApp, h as vh } from 'vue'
import { createIntelligentMD, type Session } from '@intelligent-md/runtime'
import { IntelligentMarkdown as ReactMarkdown } from '@intelligent-md/react'
import { IntelligentMarkdown as VueMarkdown } from '@intelligent-md/vue'
import { presetFunctionPlot as reactPlot } from '@intelligent-md/function-plot/react'
import { presetFunctionPlot as vuePlot } from '@intelligent-md/function-plot'
import { presetAntDesign } from '@intelligent-md/preset-ant-design'
import { presetNuxtUI } from '@intelligent-md/preset-nuxt-ui'

const query = new URLSearchParams(location.search)
const library = query.get('preset') === 'nuxt-ui' ? 'nuxt-ui' : 'ant-design'
const format = query.get('format') === 'mdc' ? 'mdc' : 'mdx'
const excludeControls = query.has('excludeControls')

async function start() {
  const main = document.querySelector('main')!
  const editor = document.createElement('textarea')
  editor.setAttribute('aria-label', '文档源码')
  const stateView = document.createElement('pre')
  stateView.id = 'state'
  const host = document.createElement('div')
  host.id = 'preview'

  const exclude = excludeControls ? (['Slider', 'NumberField', 'Button'] as const) : undefined
  let mount: (session: Session) => () => void
  let runtime: ReturnType<typeof createIntelligentMD>

  if (library === 'ant-design') {
    await import('@intelligent-md/preset-ant-design/style.css')
    runtime = createIntelligentMD({
      presets: [
        presetAntDesign({ optional: true, skeletons: true, exclude }),
        reactPlot()
      ]
    })
    mount = session => {
      const root = createRoot(host)
      root.render(rh(ReactMarkdown, { session }))
      return () => root.unmount()
    }
  } else {
    const [{ default: ui }] = await Promise.all([
      import('@nuxt/ui/vue-plugin'),
      import('./nuxt.css'),
      import('@intelligent-md/preset-nuxt-ui/style.css')
    ])
    runtime = createIntelligentMD({
      presets: [
        presetNuxtUI({ optional: true, skeletons: true, exclude }),
        vuePlot()
      ]
    })
    mount = session => {
      const app = createApp({ render: () => vh(VueMarkdown, { session }) })
      app.use(ui)
      app.mount(host)
      return () => app.unmount()
    }
  }

  let session: Session | undefined
  let unmount: (() => void) | undefined

  function renderSource(source: string, finish = true) {
    unmount?.()
    session?.dispose()
    session = runtime.open({ format, documentId: library + '-' + format })
    const sync = () => {
      stateView.textContent = JSON.stringify(session!.getSnapshot().state)
    }
    session.subscribe(sync)
    session.append(source)
    if (finish) session.finish()
    else session.flush()
    sync()
    unmount = mount(session)
  }

  editor.addEventListener('input', () => renderSource(editor.value, true))

  const partialButton = document.createElement('button')
  partialButton.id = 'stream-open'
  partialButton.type = 'button'
  partialButton.textContent = 'Stream Open'
  partialButton.addEventListener('click', () => renderSource(editor.value, false))
  main.append(editor, partialButton, stateView, host)

  renderSource('', true)
}

void start()
