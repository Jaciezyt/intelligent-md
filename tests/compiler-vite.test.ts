import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { HmrContext, ModuleNode, ResolvedConfig } from 'vite'
import { createIntelligentMD } from '@intelligent-md/runtime'
import {
  createContractExtractor,
  formatDiagnostic,
  intelligentMDContracts,
  transformSource
} from '@intelligent-md/compiler'

function makeTempProject(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'imd-compiler-vite-'))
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

test('emits clear unavailable diagnostics for null, native HTML tags, untyped JS, spreads, dynamic keys and bad tsconfig', () => {
  const fixture = makeTempProject({
    'untyped.js': 'export function UntypedCard(props) { return props.title }\n'
  })

  try {
    const code = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import { UntypedCard } from './untyped.js'

const dynamicKey = 'Dyn'
declare const extra: Record<string, unknown>

export const runtime = createIntelligentMD({
  components: {
    NullOnly: null,
    HtmlDiv: 'div',
    UntypedCard,
    [dynamicKey]: UntypedCard,
    ...extra
  }
})
`
    const warnResult = transformSource(join(fixture.dir, 'reg.ts'), code, {
      root: fixture.dir,
      tsconfig: join(fixture.dir, 'nonexistent-tsconfig.json'),
      onUnavailable: 'warn'
    })

    assert.equal(warnResult.changed, false)
    const codes = new Set(warnResult.diagnostics.map(d => d.code))
    assert.ok(codes.has('COMPILER_UNAVAILABLE'))
    assert.ok(codes.has('CONTRACT_UNAVAILABLE'))
    assert.ok(codes.has('DYNAMIC_KEY_UNAVAILABLE'))
    assert.ok(codes.has('SPREAD_UNAVAILABLE'))
    assert.ok(warnResult.diagnostics.some(d => d.component === 'NullOnly' && d.level === 'warning'))
    assert.ok(warnResult.diagnostics.some(d => d.component === 'HtmlDiv' && d.message.includes('div')))
    assert.ok(warnResult.diagnostics.some(d => d.component === 'UntypedCard' && d.message.includes('untyped')))
    assert.ok(formatDiagnostic(warnResult.diagnostics[0]).includes('[intelligent-md/compiler]'))

    const errResult = transformSource(join(fixture.dir, 'reg.ts'), code, {
      root: fixture.dir,
      onUnavailable: 'error'
    })
    assert.ok(errResult.diagnostics.some(d => d.component === 'NullOnly' && d.level === 'error'))

    const silentResult = transformSource(join(fixture.dir, 'reg.ts'), code, {
      root: fixture.dir,
      onUnavailable: 'silent'
    })
    assert.equal(silentResult.diagnostics.filter(d => d.code === 'CONTRACT_UNAVAILABLE').length, 0)
  } finally {
    fixture.cleanup()
  }
})

test('preserves existing playground catalogs without false-positive unavailable errors', () => {
  const extractor = createContractExtractor({
    root: process.cwd(),
    tsconfig: resolve('tsconfig.web.json')
  })
  try {
    for (const rel of ['playground/element/catalog.ts', 'playground/reka/catalog.ts', 'playground/astra/catalog.tsx']) {
      const full = resolve(rel)
      const res = extractor.transform(full, readFileSync(full, 'utf8'))
      assert.equal(res.changed, false, `expected ${rel} not to be rewritten`)
      const unavailable = res.diagnostics.filter(d => d.code === 'CONTRACT_UNAVAILABLE' || d.code === 'SPREAD_UNAVAILABLE')
      assert.deepEqual(unavailable, [], `unexpected unavailable diagnostics in ${rel}: ${JSON.stringify(unavailable)}`)
    }
  } finally {
    extractor.dispose()
  }
})

test('end-to-end: transformed registry executes directly with createIntelligentMD, parsing and generatePrompt', () => {
  const fixture = makeTempProject({
    'Callout.vue': `
<script setup lang="ts">
/**
 * Highlighted callout box.
 * @imd-content inline
 */
defineProps<{
  title: string
  tone?: 'info' | 'warning'
}>()
</script>
<template><aside><slot /></aside></template>
`
  })

  try {
    const source = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import Callout from './Callout.vue'

const components = { Callout }
export const runtime = createIntelligentMD({ components })
`
    const result = transformSource(join(fixture.dir, 'app.ts'), source, { root: fixture.dir })
    assert.equal(result.changed, true)
    assert.ok(result.code.includes('"content":"inline"'))

    const runtime = createIntelligentMD({
      layouts: false,
      components: {
        Callout: { component: () => null, contract: result.injected.Callout.contract }
      }
    })
    const prompt = JSON.parse(runtime.generatePrompt({ format: 'mdx' }))
    assert.equal(prompt.components.Callout.content, 'inline')
    assert.deepEqual(prompt.components.Callout.props.tone, { type: 'enum', values: ['info', 'warning'] })

    const session = runtime.open({ documentId: 'e2e', format: 'mdx' })
    session.append('<Callout title="Note" tone="warning">Check **this**</Callout>')
    session.finish()
    const snap = session.getSnapshot()
    assert.equal(snap.diagnostics.length, 0)
    assert.equal(snap.tree.children[0].type, 'component')
    if (snap.tree.children[0].type === 'component') {
      assert.equal(snap.tree.children[0].props.title, 'Note')
      assert.equal(snap.tree.children[0].props.tone, 'warning')
    }
    session.dispose()
  } finally {
    fixture.cleanup()
  }
})

test('Vite plugin transforms registries, warns/errors on unavailable components, and propagates HMR updates', () => {
  const fixture = makeTempProject({
    'Badge.vue': `
<script setup lang="ts">
defineProps<{ label: string }>()
</script>
<template><span>{{ label }}</span></template>
`
  })

  try {
    const warnings: string[] = []
    const watched: string[] = []
    const plugin = intelligentMDContracts({ root: fixture.dir, onUnavailable: 'warn' })
    const configResolved = plugin.configResolved as (cfg: ResolvedConfig) => void
    configResolved({ root: fixture.dir, command: 'serve' } as ResolvedConfig)

    const transform = plugin.transform as (
      this: { warn(m: string): void; error(m: string): never; addWatchFile(f: string): void },
      code: string,
      id: string
    ) => { code: string; map: null } | null

    const ctx = {
      warn: (m: string) => warnings.push(m),
      error: (m: string): never => { throw new Error(m) },
      addWatchFile: (f: string) => watched.push(f)
    }

    // Fast-path skips non-registry files
    assert.equal(transform.call(ctx, 'export const x = 1', join(fixture.dir, 'plain.ts')), null)
    assert.equal(transform.call(ctx, 'createIntelligentMD({})', join(fixture.dir, 'style.css')), null)

    const regPath = join(fixture.dir, 'catalog.ts')
    const regCode = `
import { createIntelligentMD } from '@intelligent-md/runtime'
import Badge from './Badge.vue'

export const rt = createIntelligentMD({
  components: { Badge, Missing: null }
})
`
    const first = transform.call(ctx, regCode, regPath)
    assert.ok(first)
    assert.ok(first.code.includes('"label":{"type":"string","required":true}'))
    assert.ok(watched.some(f => f.endsWith('Badge.vue')))
    assert.ok(warnings.some(w => w.includes('CONTRACT_UNAVAILABLE') && w.includes('Missing')))

    // Update Badge.vue and trigger HMR
    writeFileSync(
      join(fixture.dir, 'Badge.vue'),
      '<script setup lang="ts">defineProps<{ label: string; count?: number }>()</script><template><slot /></template>',
      'utf8'
    )
    const regMod = { id: regPath } as ModuleNode
    const invalidated: ModuleNode[] = []
    const handleHotUpdate = plugin.handleHotUpdate as (hmr: HmrContext) => ModuleNode[] | void
    const updatedMods = handleHotUpdate({
      file: join(fixture.dir, 'Badge.vue'),
      modules: [],
      server: {
        moduleGraph: {
          getModulesByFile: (f: string) => (f === regPath.replace(/\\/g, '/') ? new Set([regMod]) : undefined),
          invalidateModule: (m: ModuleNode) => invalidated.push(m)
        }
      }
    } as unknown as HmrContext)
    assert.deepEqual(updatedMods, [regMod])
    assert.deepEqual(invalidated, [regMod])

    const second = transform.call(ctx, regCode, regPath)
    assert.ok(second)
    assert.ok(second.code.includes('"count":{"type":"number"}'))
    assert.ok(second.code.includes('"content":"blocks"'))

    // Strict error mode throws on unavailable component
    const strictPlugin = intelligentMDContracts({ root: fixture.dir, onUnavailable: 'error' })
    ;(strictPlugin.configResolved as (cfg: ResolvedConfig) => void)({ root: fixture.dir, command: 'build' } as ResolvedConfig)
    const strictTransform = strictPlugin.transform as typeof transform
    assert.throws(
      () => strictTransform.call(ctx, regCode, regPath),
      /CONTRACT_UNAVAILABLE.*Missing/
    )
  } finally {
    fixture.cleanup()
  }
})
