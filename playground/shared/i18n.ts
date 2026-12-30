import { useSyncExternalStore } from 'react'
import type { LocaleLink } from '@astrafoundry/design/ui'

export type Locale = 'zh' | 'en'

const STORAGE_KEY = 'imd-locale'
const listeners = new Set<() => void>()

function notify() {
  for (const listener of [...listeners]) listener()
}

export function normalizeLocale(raw: string | null | undefined): Locale | undefined {
  if (!raw) return undefined
  const lower = raw.trim().toLowerCase()
  if (lower === 'zh' || lower.startsWith('zh-') || lower.startsWith('zh_')) return 'zh'
  if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en'
  return undefined
}

export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return 'en'
  const candidates = [...(navigator.languages ?? []), navigator.language]
  for (const candidate of candidates) {
    const matched = normalizeLocale(candidate)
    if (matched) return matched
  }
  return 'en'
}

export function readStoredLocale(): Locale | undefined {
  try {
    return normalizeLocale(localStorage.getItem(STORAGE_KEY))
  } catch {
    return undefined
  }
}

export function saveLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch { /* Ignore storage restrictions. */ }
}

export function readQueryLocale(search = typeof location !== 'undefined' ? location.search : ''): Locale | undefined {
  return normalizeLocale(new URLSearchParams(search).get('lang'))
}

export function resolveLocale(search = typeof location !== 'undefined' ? location.search : ''): Locale {
  return readQueryLocale(search) ?? readStoredLocale() ?? detectBrowserLocale()
}

export function applyDocumentLang(locale: Locale) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  }
}

export function syncLocaleFromLocation(persistQuery = false): Locale {
  const fromQuery = readQueryLocale()
  if (fromQuery && persistQuery) saveLocale(fromQuery)
  const locale = fromQuery ?? readStoredLocale() ?? detectBrowserLocale()
  applyDocumentLang(locale)
  notify()
  return locale
}

export function setLocale(locale: Locale) {
  saveLocale(locale)
  applyDocumentLang(locale)
  notify()
}

export function buildLocaleHref(
  target: Locale,
  href = typeof location !== 'undefined' ? location.href : 'http://localhost/'
): string {
  const url = new URL(href, 'http://localhost/')
  url.searchParams.set('lang', target)
  const search = url.searchParams.toString()
  return (search ? '?' + search : './') + url.hash
}

export function buildLocaleLinks(current: Locale): readonly LocaleLink[] {
  return [
    { locale: 'zh', tag: 'zh-CN', name: '简体中文', href: buildLocaleHref('zh'), current: current === 'zh' },
    { locale: 'en', tag: 'en', name: 'English', href: buildLocaleHref('en'), current: current === 'en' }
  ]
}

export function useLocale(): Locale {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener)
      const onPop = () => {
        applyDocumentLang(resolveLocale())
        listener()
      }
      window.addEventListener('popstate', onPop)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('popstate', onPop)
      }
    },
    () => resolveLocale(),
    () => 'en'
  )
}
