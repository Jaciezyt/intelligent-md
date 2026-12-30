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
import { mergeDialects, resolveDialects, type ComponentContract, type DiagnosticEvent, type DialectsConfig } from '@intelligent-md/core'
export { resolveDialects }
export type { CalloutDialect, CalloutKind, CalloutNode, DialectOptions, DialectsConfig, ResolvedDialects } from '@intelligent-md/core'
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
import {
  definePreset,
  resolvePresets,
  scopePreset,
  type ExplicitRegistration,
  type Preset,
  type PresetFactory,
  type PresetInput,
  type PresetScopeOptions,
  type PresetUI,
  type ResolvedPresetOptions
} from './preset.ts'
import { register, type Binding, type ComponentRegistry } from './registration.ts'
import type { BindingFallback } from './numeric-binding.ts'
import { openSession, type OpenOptions, type Session } from './session.ts'

export { definePreset, resolvePresets, scopePreset }
export type {
  ExplicitRegistration,
  Preset,
  PresetFactory,
  PresetInput,
  PresetScopeOptions,
  PresetUI,
  ResolvedPresetOptions
}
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
export type { BindingFallback } from './numeric-binding.ts'
export type { InstanceContext, NodeInfo, OpenOptions, PendingPlaceholder, Session, Snapshot } from './session.ts'
export type { ExportDocumentOptions, SessionExportOptions } from './export.ts'

export type Runtime = {
  activeRequests(): number
  refreshPermissions(): void
  readonly contracts: readonly ComponentContract[]
  readonly ui?: PresetUI
  generatePrompt(options: PromptOptions): string
  exportDocument(options: ExportDocumentOptions): ConvertResult
  open(options: OpenOptions): Session
  replaceComponents(next: ComponentRegistry): void
}

export function createIntelligentMD({ presets, components, markdown, ui, layouts, images, dialects, bindingFallback, onDiagnostic, services: hostServices, ...policy }: Policy & {
  presets?: readonly PresetInput[]
  components?: ComponentRegistry
  markdown?: MarkdownRoutes
  ui?: PresetUI
  layouts?: boolean
  images?: ImagePolicy
  dialects?: DialectsConfig
  bindingFallback?: BindingFallback
  onDiagnostic?: (event: DiagnosticEvent) => void
} = {}): Runtime {
  const resolved = resolvePresets(presets, { components, markdown, ui, services: hostServices, layouts, dialects })
  const services = scheduler({ ...policy, ...(resolved.services !== undefined ? { services: resolved.services } : {}) })
  let table = register(resolved.components, undefined, resolved.layouts)
  validateMarkdownRoutes(resolved.markdown, table)
  const contracts = Object.freeze(Array.from(table.values(), b => b.contract))
  const sessions = new Set<(bindingsChanged?: boolean) => void>()
  function binding(name: string): Binding {
    const entry = table.get(name)
    if (!entry) throw new RangeError(`Unknown component: ${name}`)
    return entry
  }
  const markdownRoute = (element: MarkdownElement) => resolveMarkdownRoute(element, resolved.markdown, name => table.get(name))
  return Object.freeze({
    contracts,
    ...(resolved.ui !== undefined ? { ui: resolved.ui } : {}),
    generatePrompt(options: PromptOptions) { return generatePrompt(table, services, options) },
    exportDocument(options: ExportDocumentOptions) {
      return exportDocumentWithContracts(contracts, options, images, resolved.dialects)
    },
    activeRequests: services.active,
    refreshPermissions() {
      services.refresh()
      for (const refresh of [...sessions]) refresh()
    },
    open(options: OpenOptions) {
      const mergedDialects = mergeDialects(resolved.dialects, options.dialects)
      const sessionOptions: OpenOptions = {
        ...options,
        ...(options.images === undefined && images !== undefined ? { images } : {}),
        ...(mergedDialects !== undefined ? { dialects: mergedDialects } : {}),
        ...(options.bindingFallback === undefined && bindingFallback !== undefined ? { bindingFallback } : {})
      }
      const { session, refresh } = openSession({
        options: sessionOptions,
        services,
        contracts,
        ui: resolved.ui,
        binding,
        markdown: markdownRoute,
        remove: () => sessions.delete(refresh),
        onDiagnostic
      })
      sessions.add(refresh)
      return session
    },
    replaceComponents(next: ComponentRegistry) {
      const candidate = register(next, table, resolved.layouts)
      if (Array.from(candidate).every(([name, entry]) => entry === table.get(name))) return
      table = candidate
      // A view can use a registered control even when it has no node of its own.
      for (const refresh of [...sessions]) refresh(true)
    }
  })
}
