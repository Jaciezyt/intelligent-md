import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createContractExtractor, transformSource } from '@intelligent-md/compiler'

function makeTempProject(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'imd-compiler-edge-'))
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir')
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

test('extracts Vue options-API SFC and local defineComponent AST slot/default usage', () => {
  const fixture = makeTempProject({
    'OptionsBox.vue': `
<script lang="ts">
import { defineComponent } from 'vue'
/**
 * Box written with defineComponent inside SFC.
 */
export default defineComponent({
  props: {
    heading: { type: String, required: true },
    padded: { type: Boolean, default: true }
  }
})
</script>
<template><section><slot /></section></template>
`,
    'local-vue.ts': `
import { defineComponent, h } from 'vue'
export const LocalPanel = defineComponent({
  props: {
    title: { type: String, default: 'Panel' },
    level: { type: Number, default: 2 }
  },
  setup(props, { slots }) {
    return () => h('div', [props.title, slots.default?.()])
  }
})
`
  })

  try {
    const extractor = createContractExtractor({
      root: fixture.dir,
      tsconfig: resolve('tsconfig.web.json')
    })
    try {
      const sfc = extractor.extractComponent('OptionsBox.vue')
      assert.ok(sfc.registration)
      assert.equal(sfc.registration.contract.content, 'blocks')
      assert.deepEqual(sfc.registration.contract.props.heading, { type: 'string', required: true })
      assert.deepEqual(sfc.registration.contract.props.padded, { type: 'boolean', default: true })

      const local = extractor.extractComponent('local-vue.ts', 'LocalPanel')
      assert.ok(local.registration)
      assert.equal(local.registration.contract.content, 'blocks')
      assert.deepEqual(local.registration.contract.props.title, { type: 'string', default: 'Panel' })
      assert.deepEqual(local.registration.contract.props.level, { type: 'number', default: 2 })
    } finally {
      extractor.dispose()
    }
  } finally {
    fixture.cleanup()
  }
})

test('extracts React forwardRef, memo, class components and void HTML input elements', () => {
  const fixture = makeTempProject({
    'react-forms.tsx': `
import { Component, forwardRef, memo, type InputHTMLAttributes, type ReactNode } from 'react'

export const ForwardBox = forwardRef<HTMLDivElement, { title: string; children?: ReactNode }>(
  function ForwardBox({ title, children }, ref) {
    return <div ref={ref}>{title}{children}</div>
  }
)

export const MemoChip = memo(function MemoChip({ label = 'ok' }: { label?: string }) {
  return <span>{label}</span>
})

export class ClassBanner extends Component<{ headline: string; children?: string }> {
  render() {
    return <p>{this.props.headline}{this.props.children}</p>
  }
}

export function VoidInput(props: InputHTMLAttributes<HTMLInputElement> & { placeholder?: string }) {
  return <input {...props} />
}
`
  })

  try {
    const code = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import { ForwardBox, MemoChip, ClassBanner, VoidInput } from './react-forms.tsx'

export const runtime = createIntelligentMD({
  components: { ForwardBox, MemoChip, ClassBanner, VoidInput }
})
`
    const res = transformSource(join(fixture.dir, 'reg.ts'), code, {
      root: fixture.dir,
      tsconfig: resolve('tsconfig.web.json')
    })
    assert.equal(res.changed, true)
    assert.equal(res.injected.ForwardBox.contract.content, 'blocks')
    assert.deepEqual(res.injected.ForwardBox.contract.props.title, { type: 'string', required: true })

    assert.equal(res.injected.MemoChip.contract.content, 'none')
    assert.deepEqual(res.injected.MemoChip.contract.props.label, { type: 'string' })

    assert.equal(res.injected.ClassBanner.contract.content, 'inline')
    assert.deepEqual(res.injected.ClassBanner.contract.props.headline, { type: 'string', required: true })

    assert.equal(res.injected.VoidInput.contract.content, 'none')
    assert.deepEqual(res.injected.VoidInput.contract.props.placeholder, { type: 'string' })
  } finally {
    fixture.cleanup()
  }
})

test('reports INVALID_ANNOTATION, DUPLICATE_PROP_ALIAS, and CONVERTER_UNTYPED diagnostics', () => {
  const fixture = makeTempProject({
    'BadProps.vue': `
<script setup lang="ts">
/**
 * @imd-content invalid-mode
 */
defineProps<{
  /** @imd-integer */
  label?: string
  /** @imd-min 20 @imd-max 5 */
  ratio?: number
  fooBar?: string
  'foo-bar'?: string
  value?: number
}>()
</script>
<template><div /></template>
`
  })

  try {
    const code = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import BadProps from './BadProps.vue'

export const runtime = createIntelligentMD({
  components: {
    BadProps: {
      component: BadProps,
      encode: { value: (v: unknown) => v },
      decode: { change: (raw: unknown) => raw }
    }
  }
})
`
    const res = transformSource(join(fixture.dir, 'reg.ts'), code, { root: fixture.dir })
    assert.equal(res.changed, true)
    const codes = new Set(res.diagnostics.map(d => d.code))
    assert.ok(codes.has('INVALID_ANNOTATION'))
    assert.ok(codes.has('DUPLICATE_PROP_ALIAS'))
    assert.ok(codes.has('CONVERTER_UNTYPED'))
    assert.equal(res.diagnostics.filter(d => d.code === 'INVALID_ANNOTATION').length, 3)
  } finally {
    fixture.cleanup()
  }
})
