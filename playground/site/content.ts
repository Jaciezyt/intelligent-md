import type { Locale } from '../shared/i18n.ts'
import type { PlaygroundId } from '../shared/playground.ts'
import { heroSourceEn, siteContentEn } from './content-en.ts'
import { heroSourceZh, siteContentZh } from './content-zh.ts'

export type HeroPresetId = 'plot' | 'bind' | 'blog' | 'recovery'
export type CapabilityIconId = 'blocks' | 'zap' | 'git-compare' | 'shield-check' | 'braces' | 'cpu'

export type LibraryShowcase = {
  id: PlaygroundId
  name: string
  framework: string
  summary: string
  emphasis?: 'plain' | 'focus'
}

export type QuickstartTab = {
  id: string
  label: string
  lang: string
  code: string
}

export type SiteContent = {
  title: string
  header: {
    navAria: string
    docs: string
    playground: string
    localeLabel: string
    toLight: string
    toDark: string
  }
  hero: {
    title: string
    subtitle: string
    primaryCta: string
    docsCta: string
  }
  stage: {
    sectionAria: string
    presetLabel: string
    formatLabel: string
    exportButton: string
    stopPlayback: string
    startPlayback: string
    sourceSuffix: string
    editableBadge: string
    reset: string
    editorAria: string
    previewTitle: string
    streamingBadge: string
    drawerClose: string
    drawerTitle: string
  }
  heroPresets: ReadonlyArray<{ id: HeroPresetId; label: string }>
  libraries: {
    heading: string
    subtitle: string
    openLabel: string
    openDemo: (name: string) => string
    chatLabel: string
    chatAria: (name: string) => string
    compareLabel: string
    items: readonly LibraryShowcase[]
    charts: LibraryShowcase
  }
  capabilities: {
    heading: string
    subtitle: string
    items: ReadonlyArray<{ icon: CapabilityIconId; title: string; body: string }>
  }
  quickstart: {
    heading: string
    subtitle: string
    docsCardTitle: string
    docsCardBody: string
    browseDocs: string
    apiRef: string
    codeLabels: { writing: string; ready: string; copy: string; copied: string }
    tabs: readonly QuickstartTab[]
  }
  footer: {
    tagline: string
    demosTitle: string
    chatTitle: string
    chatNames: Record<'astra' | 'element' | 'antd' | 'nuxt-ui', string>
    docsTitle: string
    docsLinks: ReadonlyArray<{ id: string; label: string }>
    openSourceTitle: string
  }
}

export function getSiteContent(locale: Locale): SiteContent {
  return locale === 'en' ? siteContentEn : siteContentZh
}

export function heroSource(preset: HeroPresetId, format: 'mdx' | 'mdc', locale: Locale = 'zh') {
  return locale === 'en' ? heroSourceEn(preset, format) : heroSourceZh(preset, format)
}
