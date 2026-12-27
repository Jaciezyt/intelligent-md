import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { cpus, platform, arch, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { chromium } from 'playwright'
import type { Measurements, Sample } from './fixture.ts'

const root = fileURLToPath(new URL('.', import.meta.url))
const batchKiB = Number(process.argv.find(arg => arg.startsWith('--batch-kib='))?.split('=')[1] ?? 8)
if (!Number.isSafeInteger(batchKiB) || batchKiB < 1 || batchKiB > 100) throw new Error('Expected --batch-kib=1..100')
const outDir = await mkdtemp(join(tmpdir(), 'imd-bench-'))
const config = { root, logLevel: 'error' as const, build: { outDir } }
const trials = 3
const quantile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1].toFixed(1)
function summary(values: number[]) {
  return [0.5, 0.95, 1].map(p => quantile(values, p)).join(' / ')
}
async function run() {
  await build(config)
  const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  try {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      await page.goto(server.resolvedUrls!.local[0])
      const measure = (sample: Sample) => page.evaluate(input => window.measure(input), sample)
      const environment = [platform(), arch(), cpus()[0].model, 'Node ' + process.version, 'Chromium ' + browser.version()].join(' · ')
      const results: { sample: Sample; runs: Measurements[] }[] = []
      await measure({ format: 'mdx', kind: 'controls', kib: 1, batchKiB })
      for (const format of ['mdx', 'mdc'] as const) {
        for (const kind of ['text', 'controls', 'code', 'broken'] as const) {
          for (const kib of [1, 10, 100]) {
            const sample = { format, kind, kib, batchKiB }
            const runs = []
            for (let i = 0; i < trials; i++) runs.push(await measure(sample))
            results.push({ sample, runs })
          }
        }
      }
      const raw = JSON.stringify({ environment, trials, results }, (_, value) =>
        typeof value === 'number' ? Math.round(value * 1000) / 1000 : value)
      const target = process.argv.find(arg => arg.startsWith('--raw='))?.slice(6)
      if (target) await writeFile(target, raw + '\n', { flag: 'wx' })
      if (process.argv.includes('--json')) {
        console.log(raw)
        return
      }
      console.log(environment + ' · ' + trials + ' 次 / 组 · 后续每批 ' + batchKiB + ' KiB\n')
      console.log('| 格式 | 内容 | KiB | 滑块 | 批次数 | 首段可见 | 解析与会话 | Vue 提交 | 整批 | 最长帧等待 |')
      console.log('| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- | ---: |')
      for (const { sample, runs } of results) {
        const batches = runs.flatMap(r => r.batches)
        console.log('| ' + [sample.format, sample.kind, sample.kib, runs[0].sliders, batches.length,
          summary(runs.map(r => r.first)), summary(batches.map(b => b.parse)), summary(batches.map(b => b.render)),
          summary(batches.map(b => b.total)), quantile(runs.map(r => r.longestFrame), 1)].join(' | ') + ' |')
      }
      console.log('\n' + results.length * trials + ' 次运行均通过副作用检查。')
    } finally { await browser.close() }
  } finally { await server.close() }
}
try {
  await run()
} finally {
  await rm(outDir, { recursive: true, force: true })
}
