import type { DocNode } from '@intelligent-md/core'
import readmeSource from '../../README.md?raw'
import compatibilitySource from '../../COMPATIBILITY.md?raw'
import actionsServicesSource from '../../docs/actions-services.md?raw'
import apiSource from '../../docs/api.md?raw'
import blogPortabilitySource from '../../docs/blog-portability.md?raw'
import chatSource from '../../docs/chat.md?raw'
import componentsSource from '../../docs/components.md?raw'
import examplesReadmeSource from '../../docs/examples/README.md?raw'
import hangzhouMdcSource from '../../docs/examples/hangzhou.mdc?raw'
import hangzhouMdxSource from '../../docs/examples/hangzhou.mdx?raw'
import hangzhouTreeSource from '../../docs/examples/hangzhou.tree.json?raw'
import layoutMdcSource from '../../docs/examples/layout.mdc?raw'
import layoutMdxSource from '../../docs/examples/layout.mdx?raw'
import meanValueMdxSource from '../../docs/examples/mean-value.mdx?raw'
import recoveryJsonSource from '../../docs/examples/recovery.json?raw'
import gettingStartedSource from '../../docs/getting-started.md?raw'
import kitsSource from '../../docs/kits.md?raw'
import presetsSource from '../../docs/presets.md?raw'
import streamingSource from '../../docs/streaming.md?raw'
import { demoHref, docsHref } from '../shared/playground.ts'

export type DocGroupId = 'start' | 'guides' | 'reference'
export type RelatedDemo = { label: string; href: string }
export type ExampleFile = { path: string; name: string; lang: string; content: string }
export type DocHeading = { id: string; depth: number; text: string }

export type DocPage = {
  id: string
  group: DocGroupId
  title: string
  shortTitle: string
  path: string
  description: string
  source: string
  related?: readonly RelatedDemo[]
}

export type ResolvedDocLink =
  | { kind: 'hash'; hash: string }
  | { kind: 'doc'; docId: string; hash?: string; href: string }
  | { kind: 'playground'; href: string }
  | { kind: 'example'; file: ExampleFile }
  | { kind: 'external'; href: string }
  | { kind: 'repo'; repoPath: string }

export const docGroups: ReadonlyArray<{ id: DocGroupId; label: string }> = [
  { id: 'start', label: '入门与总览' },
  { id: 'guides', label: '核心指南' },
  { id: 'reference', label: '参考与样例' }
]

export const docPages: readonly DocPage[] = [
  {
    id: 'getting-started',
    group: 'start',
    title: '快速上手',
    shortTitle: '快速上手',
    path: 'docs/getting-started.md',
    description: '包架构、Vue 3 / React 18+ 接入、MDX / MDC 切换、流式会话与数学公式',
    source: gettingStartedSource,
    related: [
      { label: 'AstraFoundry (React)', href: demoHref('astra') },
      { label: 'Element Plus (Vue 3)', href: demoHref('element') },
      { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
    ]
  },
  {
    id: 'overview',
    group: 'start',
    title: '项目总览',
    shortTitle: '项目总览 (README)',
    path: 'README.md',
    description: '核心定位、文档导航、本地演示入口、最小接入代码与仓库目录',
    source: readmeSource,
    related: [
      { label: 'AstraFoundry Demo', href: demoHref('astra') },
      { label: '官网实时舞台', href: './#live-demo' }
    ]
  },
  {
    id: 'chat',
    group: 'start',
    title: 'Playground 与对话联调',
    shortTitle: 'Playground 与对话',
    path: 'docs/chat.md',
    description: '本地模拟对话、本机代理与浏览器 BYOK 配置、三大 UI 库演示说明',
    source: chatSource,
    related: [
      { label: 'AstraFoundry 对话', href: demoHref('astra', { chat: true }) },
      { label: 'Element Plus 对话', href: demoHref('element', { chat: true }) },
      { label: 'Reka UI 对话', href: demoHref('reka', { chat: true }) }
    ]
  },
  {
    id: 'components',
    group: 'guides',
    title: '组件注册与 UI 库适配',
    shortTitle: '组件与 UI 库适配',
    path: 'docs/components.md',
    description: 'ComponentContract、Shape 校验、编译器提取、第三方库映射、内置布局与热换库',
    source: componentsSource,
    related: [
      { label: 'Reka UI 热换库示例', href: demoHref('reka') },
      { label: 'Element Plus 注册示例', href: demoHref('element') }
    ]
  },
  {
    id: 'streaming',
    group: 'guides',
    title: '流式渲染、预览与容错',
    shortTitle: '流式渲染与容错',
    path: 'docs/streaming.md',
    description: 'preview 策略、骨架占位、逐字动效、展示属性容错、错误边界与诊断码',
    source: streamingSource,
    related: [
      { label: 'Element Plus 流式回放', href: demoHref('element', { example: 'stream' }) },
      { label: 'AstraFoundry 局部容错', href: demoHref('astra', { example: 'recovery' }) }
    ]
  },
  {
    id: 'actions-services',
    group: 'guides',
    title: '状态、动作、服务与模型集成',
    shortTitle: '状态、动作与服务',
    path: 'docs/actions-services.md',
    description: 'bind 联动、id / action 路由、外部服务权限调度与 generatePrompt 对接大模型',
    source: actionsServicesSource,
    related: [
      { label: 'Reka UI 地图动作', href: demoHref('reka', { example: 'map' }) },
      { label: 'AstraFoundry 状态联动', href: demoHref('astra', { example: 'reading' }) }
    ]
  },
  {
    id: 'blog-portability',
    group: 'guides',
    title: '博客站无缝移植（MDX / MDC）',
    shortTitle: '博客站无缝移植',
    path: 'docs/blog-portability.md',
    description: '标准 MDX v2/v3 与 @nuxtjs/mdc 导出、状态固化、原生 Markdown 路由与博客适配层',
    source: blogPortabilitySource,
    related: [
      { label: 'AstraFoundry 博客移植', href: demoHref('astra', { example: 'blog' }) },
      { label: 'Element Plus 博客移植', href: demoHref('element', { example: 'blog' }) }
    ]
  },
  {
    id: 'kits',
    group: 'guides',
    title: '官方套件指南',
    shortTitle: '官方套件指南',
    path: 'docs/kits.md',
    description: '@intelligent-md/function-plot 函数图与 @intelligent-md/map 地图套件接入',
    source: kitsSource,
    related: [
      { label: 'AstraFoundry 函数图', href: demoHref('astra', { example: 'quadratic' }) },
      { label: 'Reka UI 地图示例', href: demoHref('reka', { example: 'map' }) }
    ]
  },
  {
    id: 'presets',
    group: 'guides',
    title: 'UI 预设指南（Presets）',
    shortTitle: 'UI 预设指南',
    path: 'docs/presets.md',
    description: 'definePreset / presets 组合机制与 AstraFoundry、Element Plus、Reka UI 官方预设',
    source: presetsSource,
    related: [
      { label: 'AstraFoundry Demo', href: demoHref('astra') },
      { label: 'Element Plus Demo', href: demoHref('element') },
      { label: 'Reka UI Demo', href: demoHref('reka') }
    ]
  },
  {
    id: 'api',
    group: 'reference',
    title: 'API 参考',
    shortTitle: 'API 参考',
    path: 'docs/api.md',
    description: 'runtime、react、vue、parser、compiler 与 core 全部公开接口与类型签名',
    source: apiSource
  },
  {
    id: 'compatibility',
    group: 'reference',
    title: '语法兼容表',
    shortTitle: '语法兼容表',
    path: 'COMPATIBILITY.md',
    description: 'MDX / MDC 声明式子集输入约定、解析与流式额度及容错降级边界',
    source: compatibilitySource
  },
  {
    id: 'examples',
    group: 'reference',
    title: '样例与容错夹具',
    shortTitle: '样例与容错夹具',
    path: 'docs/examples/README.md',
    description: '双格式标准输入、期望语义树与故障恢复测试夹具说明',
    source: examplesReadmeSource,
    related: [
      { label: 'Element Plus 杭州一日游', href: demoHref('element', { example: 'tour' }) },
      { label: 'Reka UI 内置布局', href: demoHref('reka', { example: 'layout' }) }
    ]
  }
]

export const defaultDocId = docPages[0].id

export const exampleFiles: readonly ExampleFile[] = [
  { path: 'docs/examples/hangzhou.mdx', name: 'hangzhou.mdx', lang: 'mdx', content: hangzhouMdxSource },
  { path: 'docs/examples/hangzhou.mdc', name: 'hangzhou.mdc', lang: 'mdc', content: hangzhouMdcSource },
  { path: 'docs/examples/hangzhou.tree.json', name: 'hangzhou.tree.json', lang: 'json', content: hangzhouTreeSource },
  { path: 'docs/examples/layout.mdx', name: 'layout.mdx', lang: 'mdx', content: layoutMdxSource },
  { path: 'docs/examples/layout.mdc', name: 'layout.mdc', lang: 'mdc', content: layoutMdcSource },
  { path: 'docs/examples/mean-value.mdx', name: 'mean-value.mdx', lang: 'mdx', content: meanValueMdxSource },
  { path: 'docs/examples/recovery.json', name: 'recovery.json', lang: 'json', content: recoveryJsonSource }
]

const docById = new Map(docPages.map(page => [page.id, page]))
const docByPath = new Map(docPages.map(page => [page.path, page]))
const exampleByPath = new Map(exampleFiles.map(file => [file.path, file]))

const playgroundTargets: Record<string, string> = {
  'playground/site/main.tsx': './',
  'playground/element/main.ts': demoHref('element'),
  'playground/astra/main.tsx': demoHref('astra'),
  'playground/reka/main.ts': demoHref('reka')
}

export function getDocPage(id?: string | null): DocPage {
  if (id && docById.has(id)) return docById.get(id)!
  return docPages[0]
}

export function getAdjacentDocs(id: string): { prev?: DocPage; next?: DocPage } {
  const index = docPages.findIndex(page => page.id === id)
  if (index < 0) return {}
  return {
    prev: index > 0 ? docPages[index - 1] : undefined,
    next: index + 1 < docPages.length ? docPages[index + 1] : undefined
  }
}

export function resolveRepoPath(baseFile: string, relative: string): string {
  const baseParts = baseFile.split('/').slice(0, -1)
  const parts = relative.startsWith('/') ? [] : [...baseParts]
  for (const segment of relative.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') parts.pop()
    else parts.push(segment)
  }
  return parts.join('/')
}

export function resolveDocLink(currentDocPath: string, rawHref: string): ResolvedDocLink {
  if (rawHref.startsWith('#')) return { kind: 'hash', hash: rawHref.slice(1) }
  if (/^https?:\/\//i.test(rawHref)) return { kind: 'external', href: rawHref }
  if (rawHref.startsWith('?') || rawHref === './' || rawHref === '/') {
    return { kind: 'playground', href: rawHref === '/' ? './' : rawHref }
  }
  const hashIndex = rawHref.indexOf('#')
  const pathPart = hashIndex >= 0 ? rawHref.slice(0, hashIndex) : rawHref
  const hash = hashIndex >= 0 ? rawHref.slice(hashIndex + 1) : undefined
  const repoPath = resolveRepoPath(currentDocPath, pathPart)
  const doc = docByPath.get(repoPath)
  if (doc) return { kind: 'doc', docId: doc.id, hash, href: docsHref(doc.id, hash) }
  const playgroundHref = playgroundTargets[repoPath]
  if (playgroundHref) return { kind: 'playground', href: playgroundHref }
  const example = exampleByPath.get(repoPath)
  if (example) return { kind: 'example', file: example }
  return { kind: 'repo', repoPath }
}

function nodePlainText(nodes: readonly DocNode[]): string {
  return nodes.map(node => {
    if ('value' in node) return node.value
    if ('children' in node) return nodePlainText(node.children)
    return ''
  }).join('')
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function extractHeadings(nodes: readonly DocNode[]): DocHeading[] {
  const counts = new Map<string, number>()
  const out: DocHeading[] = []
  function visit(list: readonly DocNode[]) {
    for (const node of list) {
      if (node.type === 'heading') {
        const text = nodePlainText(node.children).trim()
        const base = slugifyHeading(text) || 'section'
        const seen = counts.get(base) ?? 0
        counts.set(base, seen + 1)
        out.push({ id: seen === 0 ? base : `${base}-${seen}`, depth: node.depth, text })
      } else if ('children' in node) {
        visit(node.children)
      }
    }
  }
  visit(nodes)
  return out
}

export function findHeadingId(headings: readonly DocHeading[], rawHash: string): string | undefined {
  let target = rawHash.replace(/^#/, '')
  try {
    target = decodeURIComponent(target)
  } catch { /* Keep raw hash when percent-decoding fails. */ }
  const normalized = target.trim().toLowerCase()
  if (!normalized) return undefined
  return headings.find(h => h.id.toLowerCase() === normalized)?.id
    ?? headings.find(h => h.id.toLowerCase().startsWith(normalized + '-'))?.id
    ?? headings.find(h => h.id.toLowerCase().startsWith(normalized))?.id
}
