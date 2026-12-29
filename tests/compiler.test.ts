import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ContractError } from '@intelligent-md/core'
import { createIntelligentMD } from '@intelligent-md/runtime'
import {
  createContractExtractor,
  extractComponentContract,
  transformSource
} from '@intelligent-md/compiler'

function makeTempProject(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'imd-compiler-'))
  for (const [rel, content] of Object.entries(files)) {
    writeFileSync(join(dir, rel), content, 'utf8')
  }
  return {
    dir,
    cleanup() {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

test('runtime missing-contract error guides users to explicit contract or compiler plugin', () => {
  const Custom = () => null
  assert.throws(
    () => createIntelligentMD({ components: { Custom } }),
    (err: unknown) => err instanceof ContractError
      && err.path === 'components.Custom.contract'
      && err.message.includes('missing logical contract')
      && err.message.includes('@intelligent-md/compiler/vite')
  )
})

test('extracts Vue <script setup lang="ts"> SFC props, slots, defaults, model and JSDoc annotations', () => {
  const fixture = makeTempProject({
    'MetricCard.vue': `
<script setup lang="ts">
/**
 * Displays a compact metric card.
 * @imd-content blocks
 */
interface MetricProps {
  title: string
  tone?: 'info' | 'success' | 'danger'
  /** @imd-integer @imd-min 0 @imd-max 100 */
  score?: number
  tags?: string[]
  range?: [number, number]
  meta?: { source: string; verified?: boolean } | null
  /** @imd-ignore */
  internalCallback?: () => void
  id?: string
}

withDefaults(defineProps<MetricProps>(), {
  tone: 'info',
  score: 50
})

const progress = defineModel<number>('progress', { default: 0 })
defineSlots<{ default?: () => unknown; header?: () => unknown }>()
void progress
</script>
<template>
  <section><slot name="header" /><slot /></section>
</template>
`
  })

  try {
    const res = extractComponentContract('MetricCard.vue', 'default', { root: fixture.dir })
    assert.ok(res.registration)
    const { contract, events } = res.registration
    assert.equal(contract.content, 'blocks')
    assert.equal(contract.description, 'Displays a compact metric card.')
    assert.deepEqual(contract.props.title, { type: 'string', required: true })
    assert.deepEqual(contract.props.tone, { type: 'enum', values: ['info', 'success', 'danger'], default: 'info' })
    assert.deepEqual(contract.props.score, { type: 'integer', min: 0, max: 100, default: 50 })
    assert.deepEqual(contract.props.tags, { type: 'array', items: { type: 'string' } })
    assert.deepEqual(contract.props.range, { type: 'array', items: { type: 'number' }, minLength: 2, maxLength: 2 })
    assert.deepEqual(contract.props.meta, {
      type: 'object',
      nullable: true,
      fields: { source: { type: 'string', required: true }, verified: { type: 'boolean' } }
    })
    assert.equal(contract.props.internalCallback, undefined)
    assert.equal(contract.props.id, undefined)
    assert.deepEqual(contract.props.progress, { type: 'number', default: 0 })
    assert.deepEqual(contract.model, { prop: 'progress', event: 'change' })
    assert.deepEqual(contract.events, { change: { type: 'number' } })
    assert.deepEqual(events, { change: 'update:progress' })
    assert.ok(res.diagnostics.some(d => d.code === 'RESERVED_PROP_SKIPPED' && d.field === 'id'))
  } finally {
    fixture.cleanup()
  }
})

test('extracts Vue SFC <template> slots, reactive destructure defaults, options API and plain JS runtime props', () => {
  const fixture = makeTempProject({
    'DestructureCard.vue': `
<script setup lang="ts">
const { label = 'Default', count = 2 } = defineProps<{ label?: string; count?: number }>()
void label
void count
</script>
<template><div><slot name="header" /><slot /></div></template>
`,
    'PlainJs.vue': `
<script setup>
defineProps({
  title: { type: String, required: true },
  active: { type: Boolean, default: false },
  items: Array
})
</script>
<template><p>{{ title }}</p></template>
`,
    'PugTemplate.vue': `
<script setup lang="ts">
defineProps<{ label: string }>()
</script>
<template lang="pug">
div
  slot
</template>
`,
    'ExternalScript.vue': `
<script src="./external.ts" lang="ts"></script>
<template><div /></template>
`
  })

  try {
    const extractor = createContractExtractor({ root: fixture.dir })
    try {
      const destruct = extractor.extractComponent('DestructureCard.vue')
      assert.equal(destruct.registration?.contract.content, 'blocks')
      assert.deepEqual(destruct.registration?.contract.props.label, { type: 'string', default: 'Default' })
      assert.deepEqual(destruct.registration?.contract.props.count, { type: 'number', default: 2 })
      assert.ok(destruct.diagnostics.some(d => d.code === 'NAMED_SLOTS_IGNORED'))

      const plainJs = extractor.extractComponent('PlainJs.vue')
      assert.equal(plainJs.registration?.contract.content, 'none')
      assert.deepEqual(plainJs.registration?.contract.props.title, { type: 'string', required: true })
      assert.deepEqual(plainJs.registration?.contract.props.active, { type: 'boolean', default: false })
      assert.equal(plainJs.registration?.contract.props.items, undefined)
      assert.ok(plainJs.diagnostics.some(d => d.code === 'UNSUPPORTED_PROP_TYPE' && d.field === 'items'))

      const pug = extractor.extractComponent('PugTemplate.vue')
      assert.equal(pug.registration?.contract.content, 'none')
      assert.ok(pug.diagnostics.some(d => d.code === 'SLOTS_INDETERMINATE' && d.message.includes('pug')))

      const ext = extractor.extractComponent('ExternalScript.vue')
      assert.equal(ext.registration, undefined)
      assert.ok(ext.diagnostics.some(d => d.code === 'SFC_UNAVAILABLE'))
    } finally {
      extractor.dispose()
    }
  } finally {
    fixture.cleanup()
  }
})

test('extracts React components (inline children, blocks, none, controlled model, DOM ChangeEvent hint, encode/decode)', () => {
  const fixture = makeTempProject({
    'components.tsx': `
export function TagPill({ tone = 'info', children }: { tone?: 'info' | 'warn'; children?: string }) {
  return <span>{tone}{children}</span>
}

export function MeterControl({ value = 0, label, onValueChange }: {
  value?: number
  label: string
  onValueChange?: (next: number) => void
}) {
  void onValueChange
  return <div>{label}:{value}</div>
}

export function RawInput({ value = '', onChange }: {
  value?: string
  onChange?: (e: { target: { value: string }; preventDefault(): void }) => void
}) {
  void onChange
  return <input value={value} />
}
`
  })

  try {
    const code = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import { TagPill, MeterControl, RawInput } from './components.tsx'

export const runtime = createIntelligentMD({
  components: {
    TagPill,
    MeterControl,
    RawInputNoDecode: RawInput,
    RawInputDecoded: {
      component: RawInput,
      events: { change: 'onChange' },
      decode: { change: (e: { target: { value: string } }) => e.target.value }
    },
    EncodedMeter: {
      component: MeterControl,
      encode: { value: (v: string) => Number(v) }
    }
  }
})
`
    const result = transformSource(join(fixture.dir, 'registry.ts'), code, {
      root: fixture.dir,
      tsconfig: resolve('tsconfig.web.json')
    })
    assert.equal(result.changed, true)

    assert.equal(result.injected.TagPill.contract.content, 'inline')
    assert.deepEqual(result.injected.TagPill.contract.props.tone, { type: 'enum', values: ['info', 'warn'], default: 'info' })

    assert.equal(result.injected.MeterControl.contract.content, 'none')
    assert.deepEqual(result.injected.MeterControl.contract.model, { prop: 'value', event: 'change' })
    assert.deepEqual(result.injected.MeterControl.contract.events, { change: { type: 'number' } })
    assert.deepEqual(result.injected.MeterControl.events, { change: 'onValueChange' })

    assert.equal(result.injected.RawInputNoDecode.contract.model, undefined)
    assert.ok(result.diagnostics.some(d => d.code === 'EVENT_NOT_SERIALIZABLE' && d.component === 'RawInputNoDecode'))

    assert.deepEqual(result.injected.RawInputDecoded.contract.model, { prop: 'value', event: 'change' })
    assert.deepEqual(result.injected.RawInputDecoded.contract.events, { change: { type: 'string' } })

    assert.deepEqual(result.injected.EncodedMeter.contract.props.value, { type: 'string' })
  } finally {
    fixture.cleanup()
  }
})

test('extracts third-party Vue (Element Plus, Reka UI) and React (AstraFoundry) components from workspace', () => {
  const code = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import { ElCard, ElAlert, ElTag } from 'element-plus'
import { AccordionItem } from 'reka-ui'
import { Badge } from '@astrafoundry/design/ui'

export const runtime = createIntelligentMD({
  components: {
    ElCard,
    ElAlert,
    ElTag,
    AccordionItem,
    Badge
  }
})
`
  const result = transformSource(resolve('playground/element/__virtual_test__.ts'), code, {
    root: process.cwd(),
    tsconfig: resolve('tsconfig.web.json')
  })

  assert.equal(result.changed, true)
  assert.equal(result.injected.ElCard.contract.content, 'blocks')
  assert.deepEqual(result.injected.ElCard.contract.props.shadow, { type: 'enum', values: ['always', 'hover', 'never'] })
  assert.ok(result.diagnostics.some(d => d.code === 'NAMED_SLOTS_IGNORED' && d.component === 'ElCard'))

  assert.deepEqual(result.injected.ElAlert.contract.props.type, {
    type: 'enum',
    values: ['primary', 'success', 'warning', 'error', 'info']
  })
  assert.equal(result.injected.ElTag.contract.content, 'blocks')
  assert.deepEqual(result.injected.AccordionItem.contract.props.value, { type: 'string', required: true })
  assert.equal(result.injected.AccordionItem.contract.content, 'blocks')
  assert.deepEqual(result.injected.Badge.contract.props.variant, { type: 'enum', values: ['soft', 'outline'] })
})
