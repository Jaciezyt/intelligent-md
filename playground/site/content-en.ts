import { createTag } from '../tag.ts'
import type { HeroPresetId, SiteContent } from './content.ts'

export function heroSourceEn(preset: HeroPresetId, format: 'mdx' | 'mdc') {
  const tag = createTag(format)
  if (preset === 'plot') {
    return [
      '## Explore the Quadratic Function $y=ax^2$',
      'Drag parameter $a$ or move the cursor on the axes. Editing the source on the left updates the plot live.',
      tag('FunctionPlot', {
        title: 'Opening Direction & Width',
        xMin: -4,
        xMax: 4,
        yMin: -12,
        yMax: 12,
        cursor: 2,
        parameters: [{ name: 'a', min: -3, max: 3, value: 1, step: 0.25 }],
        curves: [{ expression: 'a*x^2', label: '$y=ax^2$' }]
      }),
      'When $a>0$ the parabola opens upward; larger $|a|$ makes it narrower.'
    ].join('\n\n')
  }
  if (preset === 'bind') {
    return [
      '## Weekly Reading Plan',
      'Read **30 minutes** a day. Drag the slider or press the button to keep progress and document state in sync.',
      tag('Card', { title: 'Reading Progress' }, [
        tag('ProgressBar', { label: 'Completed', bind: 'reading', value: 65, tone: 'result' }),
        tag('Slider', { label: 'Reading Progress', bind: 'reading' }),
        tag('Button', { bind: 'reading', target: 100 }, 'Mark Finished')
      ].join('\n')),
      tag('Checkbox', { checked: true }, 'Finish Chapter 15'),
      tag('Checkbox', {}, 'Save a favorite quote')
    ].join('\n\n')
  }
  if (preset === 'blog') {
    return [
      '---\ntitle: Interactive Blog Post\ndate: 2026-12-29\ntags:\n  - mdx\n  - mdc\n---',
      '## Native Markdown Routing & Blog Export',
      'The `---` divider and table below are plain Markdown, routed directly to the official `@astrafoundry/design` `Separator` and `Table` primitives.',
      '---',
      '| Syntax | Rendered Component | Blog Portability |\n| :--- | :--- | :--- |\n| `---` | `Divider` (`Separator`) | Standard Markdown thematic break |\n| GFM table | Official `Table` suite | Zero-change MDX / MDC export |',
      tag('Card', { title: 'Live State (frozen on static export)' }, [
        tag('ProgressBar', { label: 'Progress', bind: 'reading', value: 70, tone: 'result' }),
        tag('Slider', { label: 'Drag before exporting', bind: 'reading' })
      ].join('\n'))
    ].join('\n\n')
  }
  return [
    '## One Faulty Component Never Breaks Reading',
    'The `ProgressBar` below receives an out-of-range value **120**. Change `120` to `45` on the left and the diagnostic clears immediately.',
    tag('Slider', { label: 'Task Progress', bind: 'task', value: 45 }),
    tag('ProgressBar', { label: 'Completed', bind: 'task', value: 120 }),
    tag('Meter', { label: 'Task Progress', bind: 'task' })
  ].join('\n\n')
}

export const siteContentEn: SiteContent = {
  title: 'intelligent-md · Streaming Interactive Markdown Engine',
  header: {
    navAria: 'Primary navigation',
    docs: 'Docs',
    playground: 'Playground',
    localeLabel: 'Switch language',
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme'
  },
  hero: {
    title: 'Turn Streaming Markdown into Interactive UI',
    subtitle: 'A streaming MDX / MDC rendering engine for Vue 3 and React that plugs directly into your existing UI library for AI chat and portable interactive docs.',
    primaryCta: 'Playground',
    docsCta: 'Read Docs'
  },
  stage: {
    sectionAria: 'Interactive live preview',
    presetLabel: 'Demo scenario',
    formatLabel: 'Document format',
    exportButton: 'Export Blog',
    stopPlayback: 'Stop Stream',
    startPlayback: 'Stream Replay',
    sourceSuffix: 'Source',
    editableBadge: 'Editable',
    reset: 'Reset',
    editorAria: 'Hero demo source',
    previewTitle: 'Live Preview',
    streamingBadge: 'Streaming…',
    drawerClose: 'Close',
    drawerTitle: 'Export Blog MDX / MDC'
  },
  heroPresets: [
    { id: 'plot', label: 'Function Plot' },
    { id: 'bind', label: 'Shared State' },
    { id: 'blog', label: 'Blog Export' },
    { id: 'recovery', label: 'Fault Isolation' }
  ],
  libraries: {
    heading: 'One Engine, Native to Leading UI Libraries',
    subtitle: 'Stop maintaining bespoke demo widgets. Every playground below connects directly to a real UI library with editable source, streaming replay, contract inspection, and multi-turn chat.',
    openDemo: name => `Open ${name} Demo`,
    chatLabel: 'Chat',
    chatAria: name => `${name} model chat`,
    items: [
      {
        id: 'astra',
        name: 'AstraFoundry',
        subtitle: 'React 19 + Sunbeam Design System',
        framework: 'React 19',
        stack: ['@astrafoundry/design', 'FunctionPlot', 'Light / Dark'],
        description: 'Built on React 19 and Sunbeam accessible primitives with the official React function-plot kit, showing streaming text fade-in, cached math, and light/dark theming.',
        highlights: ['10 editable examples with live MDX / MDC preview', 'Parametric function plots, blog export, and keyboard cursor', 'Local proxy and browser BYOK chat debugging'],
        examplesCount: '10 examples',
        emphasis: 'focus'
      },
      {
        id: 'element',
        name: 'Element Plus',
        subtitle: 'Vue 3 Enterprise UI + Vue ECharts',
        framework: 'Vue 3',
        stack: ['Element Plus', 'Vue ECharts', 'Exact Skeletons'],
        description: 'Registers Element Plus forms, timelines, image galleries, and on-demand ECharts graphs as declarative tags while letting ElRow / ElCol own page layout.',
        highlights: ['18 examples covering forms, charts, galleries, blog, and maps', 'Zero-jump skeleton placeholders and partial prop streaming', 'Local proxy and browser BYOK chat debugging'],
        examplesCount: '18 examples',
        emphasis: 'plain'
      },
      {
        id: 'reka',
        name: 'Reka UI',
        subtitle: 'Vue 3 Headless Primitives + Leaflet + Hot-Swap',
        framework: 'Vue 3',
        stack: ['Reka UI', 'Leaflet', 'Built-in Layouts', 'Hot-Swap'],
        description: 'Showcases headless Reka UI with array-valued slider codecs, built-in responsive grid layouts, OpenStreetMap geocoding and zoom actions, and live hot-swapping to Element Plus.',
        highlights: ['8 examples with map actions, function plots, and layouts', 'Hot-swap Reka UI / Element Plus sliders without losing state', 'End-to-end geocode service and instance action routing'],
        examplesCount: '8 examples',
        emphasis: 'plain'
      }
    ]
  },
  capabilities: {
    heading: 'A Component Protocol Built for Streaming LLMs',
    subtitle: 'Parser, runtime, and framework renderers are cleanly decoupled. Core packages have zero DOM or framework dependencies and handle real-world streaming edge cases.',
    items: [
      {
        icon: 'blocks',
        title: 'Bring Your Own UI Library',
        body: 'Zero lock-in to built-in styles or widgets. Map props, events, encode, and decode declaratively to connect Element Plus, Reka UI, AstraFoundry, or any Vue / React library.'
      },
      {
        icon: 'zap',
        title: 'Incremental Streaming & Skeletons',
        body: 'Render arrived props before an opening tag closes (preview: partial) and show height-matched skeletons until required props or parent containers settle.'
      },
      {
        icon: 'git-compare',
        title: 'Shared State & Action Routing',
        body: 'Link compatible controls with bind="key", and dispatch contract-validated instance actions like map flyTo or zoom via id and action.'
      },
      {
        icon: 'shield-check',
        title: 'Local Fault Isolation & Retry',
        body: 'Broken tags, out-of-range props, and render exceptions degrade inside the single faulty node with in-place retry—leaving surrounding prose and controls intact.'
      },
      {
        icon: 'braces',
        title: 'MDX / MDC Dual Format & Math',
        body: 'One contract supports both MDX and MDC, exports strict JSON schemas via generatePrompt(), and ships on-demand KaTeX math with overflow scrolling.'
      },
      {
        icon: 'cpu',
        title: 'Authorized Services & Hot-Swapping',
        body: 'External services include timeouts, race cancellation, and document-level authorization; replaceComponents() hot-swaps UI libraries while keeping state and focus.'
      }
    ]
  },
  quickstart: {
    heading: 'Register Existing Components as Declarative Tags',
    subtitle: 'Keep your business components untouched—declare prop mappings and contracts once to get schema validation, streaming rendering, and LLM prompt contracts.',
    docsCardTitle: 'Explore the Full Documentation',
    docsCardBody: 'Read about package architecture, component contracts, streaming fault tolerance, blog portability, official kits, API reference, and local proxy / BYOK chat setup.',
    browseDocs: 'Browse Docs',
    apiRef: 'API Reference',
    codeLabels: { writing: 'Writing', ready: 'Ready', copy: 'Copy code', copied: 'Copied' },
    tabs: [
      {
        id: 'react-astra',
        label: 'AstraFoundry',
        lang: 'tsx',
        code: `import { createRoot } from 'react-dom/client'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import { presetAstraFunctionPlot } from '@intelligent-md/preset-astra/function-plot'
import '@intelligent-md/react/math.css'
import '@intelligent-md/preset-astra/style.css'

const runtime = createIntelligentMD({
  presets: [
    presetAstra(),
    presetAstraFunctionPlot()
  ]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="Progress" value={65} />\\n')
session.append('<Slider bind="p" label="Progress" />')
session.finish()

createRoot(document.getElementById('app')!).render(
  <IntelligentMarkdown session={session} />
)`
      },
      {
        id: 'vue-element',
        label: 'Element Plus',
        lang: 'ts',
        code: `import { createApp, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
import 'element-plus/dist/index.css'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-element-plus/style.css'

const runtime = createIntelligentMD({
  presets: [presetElementPlus()]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="Progress" value={65} />\\n')
session.append('<Slider bind="p" label="Progress" />')
session.finish()

createApp({
  render: () => h(IntelligentMarkdown, { session })
}).mount('#app')`
      },
      {
        id: 'vue-reka',
        label: 'Reka UI',
        lang: 'ts',
        code: `import { createApp, h } from 'vue'
import { createIntelligentMD } from '@intelligent-md/runtime'
import { IntelligentMarkdown } from '@intelligent-md/vue'
import { presetReka } from '@intelligent-md/preset-reka'
import '@intelligent-md/vue/math.css'
import '@intelligent-md/preset-reka/style.css' // omit to stay fully headless

const runtime = createIntelligentMD({
  presets: [presetReka()]
})

const session = runtime.open({ format: 'mdx', documentId: 'doc-1' })
session.append('<ProgressBar bind="p" label="Progress" value={65} />\\n')
session.append('<Slider bind="p" label="Progress" />')
session.finish()

createApp({
  render: () => h(IntelligentMarkdown, { session })
}).mount('#app')`
      },
      {
        id: 'prompt',
        label: 'Prompt Contract',
        lang: 'ts',
        code: `// 1. Export a strict JSON schema from the runtime registry for your LLM
const schema = runtime.generatePrompt({
  format: 'mdx',
  documentId: 'chat-1'
})

// 2. Open a streaming session and parse tokens incrementally as they arrive
const session = runtime.open({
  format: 'mdx',
  documentId: 'chat-1',
  recoverDisplayProps: true
})

for await (const delta of streamFromModel(schema, userQuestion)) {
  session.append(delta)
  session.flush()
}
session.finish()`
      },
      {
        id: 'blog-export',
        label: 'Blog Portability',
        lang: 'ts',
        code: `// 1. Export standard MDX / Nuxt MDC from a live session (static mode freezes state)
const mdx = session.export({
  format: 'mdx',
  mode: 'static',
  frontmatter: { title: 'One Day in Hangzhou', date: '2026-12-29' }
})
const mdc = session.export({ format: 'mdc', mode: 'static' })

// 2. Reuse the exact same preset in your blog (auto-routes hr / img / table elements)
// React (Next.js / Astro / Docusaurus): @intelligent-md/react/blog
import { createMDXBlog } from '@intelligent-md/react/blog'
import { presetAstra } from '@intelligent-md/preset-astra'
const blog = createMDXBlog({ presets: [presetAstra()] })
// <blog.Provider><Post components={blog.components} /></blog.Provider>

// Vue (Nuxt Content / @nuxtjs/mdc): @intelligent-md/vue/blog
import { createMDCBlog } from '@intelligent-md/vue/blog'
import { presetElementPlus } from '@intelligent-md/preset-element-plus'
const mdcBlog = createMDCBlog({ presets: [presetElementPlus()] })
// app.use(mdcBlog.plugin)`
      }
    ]
  },
  footer: {
    tagline: 'Streaming interactive Markdown component engine for Vue 3 and React 18/19.',
    demosTitle: 'UI Library Demos',
    chatTitle: 'Chat Debugging',
    chatNames: { astra: 'AstraFoundry Chat', element: 'Element Plus Chat', reka: 'Reka UI Chat' },
    docsTitle: 'Documentation',
    docsLinks: [
      { id: 'getting-started', label: 'Getting Started' },
      { id: 'presets', label: 'UI Presets Guide' },
      { id: 'components', label: 'Components & UI Libraries' },
      { id: 'markdown', label: 'Layouts, Dialects & Routing' },
      { id: 'streaming', label: 'Streaming & Fault Tolerance' },
      { id: 'blog-portability', label: 'Blog Portability' },
      { id: 'function-plot', label: 'Function Plot Kit' },
      { id: 'map', label: 'Map Kit' },
      { id: 'api', label: 'API Reference' }
    ],
    openSourceTitle: 'Open Source & Formats'
  }
}
