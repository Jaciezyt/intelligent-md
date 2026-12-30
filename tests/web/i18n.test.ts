import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { buildLocaleHref, normalizeLocale, resolveLocale } from '../../playground/shared/i18n.ts'

const englishDocs = [
  'README.md',
  'docs/en/COMPATIBILITY.md',
  'docs/en/getting-started.md',
  'docs/en/chat.md',
  'docs/en/components.md',
  'docs/en/streaming.md',
  'docs/en/actions-services.md',
  'docs/en/blog-portability.md',
  'docs/en/kits.md',
  'docs/en/presets.md',
  'docs/en/api.md',
  'docs/en/examples/README.md'
] as const

function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function collectHeadingIds(markdown: string): Set<string> {
  const seen = new Map<string, number>()
  const ids = new Set<string>()
  let inFence = false
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match) continue
    const raw = match[2].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()
    const base = slugifyHeading(raw) || 'section'
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    ids.add(count === 0 ? base : `${base}-${count}`)
  }
  return ids
}

test('normalizeLocale maps Chinese and English language tags cleanly', () => {
  assert.equal(normalizeLocale('zh'), 'zh')
  assert.equal(normalizeLocale('zh-CN'), 'zh')
  assert.equal(normalizeLocale('zh-Hant-TW'), 'zh')
  assert.equal(normalizeLocale('zh_HK'), 'zh')
  assert.equal(normalizeLocale('en'), 'en')
  assert.equal(normalizeLocale('en-US'), 'en')
  assert.equal(normalizeLocale('EN_gb'), 'en')
  assert.equal(normalizeLocale('ja-JP'), undefined)
  assert.equal(normalizeLocale(''), undefined)
  assert.equal(normalizeLocale(null), undefined)
})

test('resolveLocale honors query > localStorage > navigator.languages > en fallback', () => {
  const storage = new Map<string, string>()
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value)
    }
  })
  const setNavigator = (language: string, languages: string[]) => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { language, languages }
    })
  }

  try {
    setNavigator('fr-FR', ['fr-FR'])
    assert.equal(resolveLocale(''), 'en')

    setNavigator('zh-CN', ['zh-CN', 'en-US'])
    assert.equal(resolveLocale(''), 'zh')

    storage.set('imd-locale', 'en')
    assert.equal(resolveLocale(''), 'en')

    assert.equal(resolveLocale('?docs=api&lang=zh'), 'zh')
    assert.equal(resolveLocale('?lang=en'), 'en')
  } finally {
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage)
    else delete (globalThis as { localStorage?: unknown }).localStorage
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator)
    else delete (globalThis as { navigator?: unknown }).navigator
  }
})

test('buildLocaleHref preserves existing query params and hash fragments', () => {
  assert.equal(buildLocaleHref('zh', 'http://localhost/'), '?lang=zh')
  assert.equal(
    buildLocaleHref('en', 'http://localhost/?docs=streaming&lang=zh#4-display-prop-recovery-recoverdisplayprops'),
    '?docs=streaming&lang=en#4-display-prop-recovery-recoverdisplayprops'
  )
})

test('all 12 English docs (root README.md + docs/en/) have zero CJK prose and valid relative links & anchors', () => {
  const headingsByFile = new Map<string, Set<string>>()
  for (const file of englishDocs) {
    assert.ok(fs.existsSync(file), `missing ${file}`)
    const content = fs.readFileSync(file, 'utf8')
    const stripped = file === 'README.md' ? content.replace('[简体中文](README.zh-CN.md)', '') : content
    assert.equal(/[\u4e00-\u9fff]/.test(stripped), false, `unexpected CJK character in ${file}`)
    headingsByFile.set(file, collectHeadingIds(content))
  }
  assert.ok(fs.existsSync('README.zh-CN.md'), 'missing README.zh-CN.md')
  assert.match(fs.readFileSync('README.zh-CN.md', 'utf8'), /\[English\]\(README\.md\)/)

  const linkRe = /(?<!!)\[([^\]]*)\]\(([^)\s]+)\)/g
  for (const file of englishDocs) {
    const content = fs.readFileSync(file, 'utf8')
    let inFence = false
    for (const line of content.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence
        continue
      }
      if (inFence) continue
      const withoutInlineCode = line.replace(/`[^`]*`/g, '')
      for (const match of withoutInlineCode.matchAll(linkRe)) {
        const href = match[2]
        if (/^(https?:|mailto:|\?)/.test(href)) continue
        if (href.startsWith('#')) {
          const id = decodeURIComponent(href.slice(1))
          assert.ok(headingsByFile.get(file)?.has(id), `broken self anchor ${href} in ${file}`)
          continue
        }
        const [filePart, hash] = href.split('#')
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), filePart))
        assert.ok(fs.existsSync(resolved), `broken target ${href} -> ${resolved} in ${file}`)
        if (resolved.startsWith('docs/') && !resolved.startsWith('docs/examples/')) {
          assert.ok(resolved.startsWith('docs/en/'), `English doc ${file} must not link to Chinese doc ${resolved}`)
        }
        if (hash && headingsByFile.has(resolved)) {
          const id = decodeURIComponent(hash)
          assert.ok(headingsByFile.get(resolved)?.has(id), `broken anchor ${href} -> ${resolved}#${id} in ${file}`)
        }
      }
    }
  }
})
