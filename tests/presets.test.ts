import assert from 'node:assert/strict'
import test from 'node:test'
import { ContractError } from '@intelligent-md/core'
import {
  createBlogStore,
  createIntelligentMD,
  definePreset,
  resolvePresets,
  scopePreset
} from '@intelligent-md/runtime'

const boxContract = { content: 'blocks', props: { title: { type: 'string' } } } as const
const lineContract = { content: 'none', props: {} } as const

test('definePreset and resolvePresets merge nested presets left-to-right with top-level overrides', () => {
  const base = definePreset(() => ({
    name: 'base',
    components: {
      Card: { component: 'base-card', contract: boxContract },
      Divider: { component: 'base-divider', contract: lineContract }
    },
    markdown: { hr: 'Divider', table: 'base-table' },
    ui: { Text: 'span', Button: 'base-btn' },
    layouts: false
  }))

  const addon = definePreset<{ label?: string }>((opts = {}) => ({
    name: 'addon',
    presets: [base()],
    components: {
      Card: { component: 'addon-card', contract: boxContract },
      Badge: { component: opts.label ?? 'addon-badge', contract: { content: 'inline', props: {} } }
    },
    markdown: { table: 'addon-table' },
    ui: { Button: 'addon-btn' },
    layouts: true
  }))

  const resolved = resolvePresets([addon({ label: 'custom-badge' }), false, null, undefined], {
    components: { Divider: { component: 'host-divider', contract: lineContract } },
    ui: { Text: 'strong' }
  })

  assert.equal((resolved.components.Card as { component: unknown }).component, 'addon-card')
  assert.equal((resolved.components.Badge as { component: unknown }).component, 'custom-badge')
  assert.equal((resolved.components.Divider as { component: unknown }).component, 'host-divider')
  assert.equal(resolved.markdown?.hr, 'Divider')
  assert.equal(resolved.markdown?.table, 'addon-table')
  assert.deepEqual(resolved.ui, { Text: 'strong', Button: 'addon-btn' })
  assert.equal(resolved.layouts, true)
})

test('scopePreset applies prefix, include, exclude and rewrites or prunes markdown component refs', () => {
  const raw = {
    name: 'sample',
    components: {
      Card: { component: 'card', contract: boxContract },
      Divider: { component: 'div', contract: lineContract },
      Image: { component: 'img', contract: { content: 'none', props: { src: { type: 'string', required: true } } } }
    },
    markdown: {
      hr: 'Divider',
      img: { component: 'Image', props: { src: 'url' } },
      table: 'direct-table'
    },
    ui: { Text: 'span' }
  } as const

  const prefixed = scopePreset(raw, { prefix: 'El', exclude: ['Image'] })
  assert.deepEqual(Object.keys(prefixed.components ?? {}), ['ElCard', 'ElDivider'])
  assert.equal(prefixed.markdown?.hr, 'ElDivider')
  assert.equal(prefixed.markdown?.img, undefined)
  assert.equal(prefixed.markdown?.table, 'direct-table')
  // Private `ui` keys stay unprefixed so kits always resolve `Text`, `Slider`, `Button`.
  assert.deepEqual(prefixed.ui, { Text: 'span' })

  const picked = scopePreset(raw, { include: ['Image'], prefix: 'Ui' })
  assert.deepEqual(Object.keys(picked.components ?? {}), ['UiImage'])
  assert.equal(picked.markdown?.hr, undefined)
  assert.deepEqual(picked.markdown?.img, { component: 'UiImage', props: { src: 'url' } })
})

test('createIntelligentMD and createBlogStore consume presets, expose ui and validate table sub-element routes', () => {
  const preset = definePreset(() => ({
    name: 'table-preset',
    components: {
      Divider: { component: 'my-hr', contract: lineContract }
    },
    markdown: {
      hr: 'Divider',
      table: 'my-table',
      thead: 'my-thead',
      tbody: 'my-tbody',
      tr: 'my-tr',
      th: 'my-th',
      td: 'my-td'
    },
    ui: { Text: 'em' },
    layouts: false
  }))

  const runtime = createIntelligentMD({ presets: [preset()] })
  assert.deepEqual(runtime.ui, { Text: 'em' })
  assert.deepEqual(runtime.contracts.map(c => c.name), ['Divider'])

  const session = runtime.open({ format: 'mdx', documentId: 'preset-doc' })
  assert.deepEqual(session.ui, { Text: 'em' })
  assert.equal(session.markdown('thead')?.kind, 'direct')
  assert.equal(session.markdown('td')?.kind, 'direct')
  session.dispose()

  const blogStore = createBlogStore({ presets: [preset()], ui: { Extra: 'b' } })
  assert.deepEqual(blogStore.ui, { Text: 'em', Extra: 'b' })
  assert.equal(blogStore.markdown('tr')?.kind, 'direct')
  blogStore.dispose()

  assert.throws(
    () => createIntelligentMD({ presets: [{ name: '' }] }),
    ContractError
  )
})
