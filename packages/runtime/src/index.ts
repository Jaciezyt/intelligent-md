import { scheduler, type Policy } from './services.ts'
import { generatePrompt, type PromptOptions } from './prompt.ts'
export type { PromptMode, PromptOptions } from './prompt.ts'
export type { LayoutName } from './layouts.ts'
export { layouts } from './layouts.ts'
export type { Services, Policy } from './services.ts'
export {
  createBlogStore,
  extractBlogAttrs,
  type BlogInstanceSpec,
  type BlogSnapshot,
  type BlogStore,
  type BlogStoreOptions
} from './blog.ts'
import type { ComponentContract, DiagnosticEvent } from '@intelligent-md/core'
import type { ConvertResult, ImagePolicy } from '@intelligent-md/parser'
export type { ImageInfo, ImagePolicy, ImageResolver } from '@intelligent-md/parser'
import { exportDocumentWithContracts, type ExportDocumentOptions } from './export.ts'
import {
  extractTableData,
  projectMarkdownProps,
  resolveMarkdownRoute,
  validateMarkdownRoutes,
  type MarkdownElement,
  type MarkdownElementSpec,
  type MarkdownRoutes,
  type MarkdownRouteTarget,
  type MarkdownTableData,
  type ProjectedMarkdownRender,
  type ResolvedMarkdownRoute
} from './markdown-routes.ts'
import { register, type Binding, type ComponentRegistry } from './registration.ts'
import { openSession, type OpenOptions, type Session } from './session.ts'

export { extractTableData, projectMarkdownProps, resolveMarkdownRoute }
export type {
  MarkdownElement,
  MarkdownElementSpec,
  MarkdownRoutes,
  MarkdownRouteTarget,
  MarkdownTableData,
  ProjectedMarkdownRender,
  ResolvedMarkdownRoute
}

export type { Binding, ComponentRegistry, Fallback, Registration } from './registration.ts'
export type { InstanceContext, NodeInfo, OpenOptions, PendingPlaceholder, Session, Snapshot } from './session.ts'
export type { ExportDocumentOptions, SessionExportOptions } from './export.ts'

export type Runtime = {
  activeRequests(): number
  refreshPermissions(): void
  readonly contracts: readonly ComponentContract[]
  generatePrompt(options: PromptOptions): string
  exportDocument(options: ExportDocumentOptions): ConvertResult
  open(options: OpenOptions): Session
  replaceComponents(next: ComponentRegistry): void
}

export function createIntelligentMD({ components = {}, markdown, layouts = true, images, onDiagnostic, ...policy }: Policy & {
  components?: ComponentRegistry
  markdown?: MarkdownRoutes
  layouts?: boolean
  images?: ImagePolicy
  onDiagnostic?: (event: DiagnosticEvent) => void
} = {}): Runtime {
  const services = scheduler(policy)
  let table = register(components, undefined, layouts)
  validateMarkdownRoutes(markdown, table)
  const contracts = Object.freeze(Array.from(table.values(), b => b.contract))
  const sessions = new Set<(bindingsChanged?: boolean) => void>()
  function binding(name: string): Binding {
    const entry = table.get(name)
    if (!entry) throw new RangeError(`Unknown component: ${name}`)
    return entry
  }
  const markdownRoute = (element: MarkdownElement) => resolveMarkdownRoute(element, markdown, name => table.get(name))
  return Object.freeze({
    contracts,
    generatePrompt(options: PromptOptions) { return generatePrompt(table, services, options) },
    exportDocument(options: ExportDocumentOptions) {
      return exportDocumentWithContracts(contracts, options, images)
    },
    activeRequests: services.active,
    refreshPermissions() {
      services.refresh()
      for (const refresh of [...sessions]) refresh()
    },
    open(options: OpenOptions) {
      const { session, refresh } = openSession({
        options: options.images === undefined && images !== undefined ? { ...options, images } : options,
        services,
        contracts,
        binding,
        markdown: markdownRoute,
        remove: () => sessions.delete(refresh),
        onDiagnostic
      })
      sessions.add(refresh)
      return session
    },
    replaceComponents(next: ComponentRegistry) {
      const candidate = register(next, table, layouts)
      if (Array.from(candidate).every(([name, entry]) => entry === table.get(name))) return
      table = candidate
      // A view can use a registered control even when it has no node of its own.
      for (const refresh of [...sessions]) refresh(true)
    }
  })
}
