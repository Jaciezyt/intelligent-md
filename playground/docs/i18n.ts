import type { Locale } from '../shared/i18n.ts'

export type DocsCopy = {
  titleSuffix: string
  defaultTitle: string
  openMenu: string
  closeMenu: string
  menuTitle: string
  siteSwitchAria: string
  docsNavLabel: string
  searchButton: string
  localeLabel: string
  toLight: string
  toDark: string
  sidebarAria: string
  playgroundsTitle: string
  tocAria: string
  tocHeading: string
  relatedTitle: string
  pagerAria: string
  prevDoc: string
  nextDoc: string
  viewSource: string
  drawerClose: string
  copySource: string
  copy: string
  copied: string
  codeLabels: { writing: string; ready: string; copy: string; copied: string }
  search: {
    title: string
    closeLabel: string
    inputAria: string
    placeholder: string
    resultsAria: string
    emptyTitle: string
    emptyDesc: string
    count: (total: number) => string
    selectHint: string
    openHint: string
    closeHint: string
  }
}

const docsCopy: Record<Locale, DocsCopy> = {
  zh: {
    titleSuffix: '文档 · intelligent-md',
    defaultTitle: '文档 · intelligent-md',
    openMenu: '打开文档目录',
    closeMenu: '关闭目录',
    menuTitle: '文档目录',
    siteSwitchAria: '站点切换',
    docsNavLabel: '文档',
    searchButton: '搜索文档',
    localeLabel: '切换语言',
    toLight: '切换到浅色主题',
    toDark: '切换到深色主题',
    sidebarAria: '文档目录',
    playgroundsTitle: '在线 Playground',
    tocAria: '本页目录',
    tocHeading: '本页目录',
    relatedTitle: '关联 Playground',
    pagerAria: '上下篇文档',
    prevDoc: '上一篇',
    nextDoc: '下一篇',
    viewSource: '查看原文',
    drawerClose: '关闭',
    copySource: '复制源码',
    copy: '复制',
    copied: '已复制',
    codeLabels: { writing: '编写中', ready: '就绪', copy: '复制代码', copied: '已复制' },
    search: {
      title: '搜索文档',
      closeLabel: '关闭搜索',
      inputAria: '搜索文档内容',
      placeholder: '搜索主题、API 或关键词（如 replaceComponents、KaTeX、BYOK）…',
      resultsAria: '文档搜索结果',
      emptyTitle: '没有找到匹配的文档',
      emptyDesc: '试试搜索组件名、API 名称或中文关键词。',
      count: total => `共检索 ${total} 篇文档`,
      selectHint: '选择',
      openHint: '打开',
      closeHint: '关闭'
    }
  },
  en: {
    titleSuffix: 'Docs · intelligent-md',
    defaultTitle: 'Docs · intelligent-md',
    openMenu: 'Open navigation menu',
    closeMenu: 'Close menu',
    menuTitle: 'Documentation',
    siteSwitchAria: 'Site switcher',
    docsNavLabel: 'Docs',
    searchButton: 'Search docs',
    localeLabel: 'Switch language',
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
    sidebarAria: 'Documentation navigation',
    playgroundsTitle: 'Live Playgrounds',
    tocAria: 'On this page',
    tocHeading: 'On this page',
    relatedTitle: 'Related Playgrounds',
    pagerAria: 'Pagination',
    prevDoc: 'Previous',
    nextDoc: 'Next',
    viewSource: 'View source',
    drawerClose: 'Close',
    copySource: 'Copy source',
    copy: 'Copy',
    copied: 'Copied',
    codeLabels: { writing: 'Writing', ready: 'Ready', copy: 'Copy code', copied: 'Copied' },
    search: {
      title: 'Search Documentation',
      closeLabel: 'Close search',
      inputAria: 'Search documentation',
      placeholder: 'Search topics, APIs, or keywords (e.g. replaceComponents, KaTeX, BYOK)…',
      resultsAria: 'Documentation search results',
      emptyTitle: 'No matching documentation found',
      emptyDesc: 'Try searching for a component name, API symbol, or keyword.',
      count: total => `Searching ${total} documents`,
      selectHint: 'Select',
      openHint: 'Open',
      closeHint: 'Close'
    }
  }
}

export function getDocsCopy(locale: Locale): DocsCopy {
  return docsCopy[locale]
}
