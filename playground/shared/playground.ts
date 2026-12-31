import type { OpenOptions } from '@intelligent-md/runtime'
import { readQueryLocale, type Locale } from './i18n.ts'

export { libraryFor, type LibraryId } from './prompt.ts'

export type PlaygroundId = 'astra' | 'element' | 'antd' | 'nuxt-ui' | 'charts'

export const githubHref = 'https://github.com/Jaciezyt/intelligent-md'

type Format = OpenOptions['format']
type Sample = readonly [label: string, question: string, slug: string]

export const libraries = [
  { id: 'astra', label: 'AstraFoundry', framework: 'React 19', query: 'astra' },
  { id: 'element', label: 'Element Plus', framework: 'Vue 3', query: 'element' },
  { id: 'antd', label: 'Ant Design', framework: 'React 19', query: 'antd' },
  { id: 'nuxt-ui', label: 'Nuxt UI', framework: 'Vue 3', query: 'nuxt-ui' },
  { id: 'charts', label: 'Charts', framework: 'ECharts · AntV · TanStack', query: 'charts' }
] as const

export function demoHref(
  id: PlaygroundId,
  options?: { example?: string; chat?: boolean; format?: Format; stream?: boolean; lang?: Locale; engine?: string }
) {
  const parts: string[] = [id]
  if (options?.engine) parts.push('engine=' + encodeURIComponent(options.engine))
  if (options?.example) parts.push('example=' + encodeURIComponent(options.example))
  if (options?.chat) parts.push('chat')
  if (options?.format === 'mdc') parts.push('mdc')
  if (options?.stream) parts.push('stream')
  const explicit = options?.lang ?? readQueryLocale()
  if (explicit) parts.push('lang=' + explicit)
  return '?' + parts.join('&')
}

export function homeHref(lang?: Locale) {
  const explicit = lang ?? readQueryLocale()
  return explicit ? `?lang=${explicit}` : './'
}

export function docsHref(slug?: string, hash?: string, lang?: Locale) {
  const parts = [slug ? 'docs=' + encodeURIComponent(slug) : 'docs']
  const explicit = lang ?? readQueryLocale()
  if (explicit) parts.push('lang=' + explicit)
  const base = '?' + parts.join('&')
  const cleanHash = hash?.replace(/^#/, '')
  return cleanHash ? base + '#' + cleanHash : base
}

export function createSamples(samples: readonly Sample[], example: (index: number, format: Format) => string) {
  const query = new URLSearchParams(location.search)
  const preset = samples.findIndex(([, , slug]) => slug === query.get('example'))
  const edits = new Map<string, string>()

  function navigate(index: number, format: Format, live: boolean) {
    const url = new URL(location.href)
    url.searchParams.set('example', samples[index][2])
    url.searchParams.delete('stream')
    for (const [key, active] of [['chat', live], ['mdc', format === 'mdc']] as const) {
      if (active) url.searchParams.set(key, '')
      else url.searchParams.delete(key)
    }
    history.replaceState(null, '', url)
  }

  return {
    preset,
    format: query.has('mdc') ? 'mdc' as const : 'mdx' as const,
    live: query.has('chat'),
    stream: query.has('stream') || query.get('example') === 'stream',
    navigate,
    read: (index: number, format: Format) => edits.get(format + index) ?? example(index, format),
    write(index: number, format: Format, source?: string) {
      if (source === undefined) edits.delete(format + index)
      else edits.set(format + index, source)
    }
  }
}
