import { ContractError, isObject, mergeDialects, type DialectsConfig } from '@intelligent-md/core'
import type { MarkdownElement, MarkdownElementSpec, MarkdownRoutes, MarkdownRouteTarget } from './markdown-routes.ts'
import type { ComponentRegistry, Registration } from './registration.ts'
import type { Services } from './services.ts'

export type PresetUI = Readonly<Record<string, unknown>>
export type ExplicitRegistration = Registration & { contract: NonNullable<Registration['contract']> }

export type Preset<Components extends ComponentRegistry = ComponentRegistry> = {
  name: string
  presets?: readonly PresetInput[]
  components?: Components
  markdown?: MarkdownRoutes
  ui?: PresetUI
  services?: Services
  layouts?: boolean
  dialects?: DialectsConfig
}

export type PresetInput = Preset | false | null | undefined

export type PresetFactory<Options = void, P extends Preset = Preset> = (options?: Options) => P

export type PresetScopeOptions<Name extends string = string> = {
  prefix?: string
  include?: readonly Name[]
  exclude?: readonly Name[]
}

export type ResolvedPresetOptions = {
  components: ComponentRegistry
  markdown?: MarkdownRoutes
  ui?: PresetUI
  services?: Services
  layouts: boolean
  dialects?: DialectsConfig
}

export function definePreset<Options = void, P extends Preset = Preset>(
  factory: (options?: Options) => P
): PresetFactory<Options, P> {
  return options => factory(options)
}

function isMarkdownSpec(value: MarkdownRouteTarget): value is MarkdownElementSpec {
  return isObject(value) && Object.hasOwn(value, 'component')
}

function rewriteMarkdownRef(
  target: MarkdownRouteTarget,
  known: ReadonlySet<string>,
  kept: ReadonlyMap<string, string>
): MarkdownRouteTarget | undefined {
  if (typeof target === 'string') return known.has(target) ? kept.get(target) : target
  if (isMarkdownSpec(target) && typeof target.component === 'string') {
    if (!known.has(target.component)) return target
    const nextName = kept.get(target.component)
    return nextName ? { ...target, component: nextName } : undefined
  }
  return target
}

function rewriteMarkdownRoutes(
  routes: MarkdownRoutes | undefined,
  known: ReadonlySet<string>,
  kept: ReadonlyMap<string, string>
): MarkdownRoutes | undefined {
  if (!routes) return undefined
  const out: MarkdownRoutes = {}
  for (const [element, target] of Object.entries(routes)) {
    if (target === undefined) continue
    const rewritten = rewriteMarkdownRef(target, known, kept)
    if (rewritten !== undefined) out[element as MarkdownElement] = rewritten
  }
  return out
}

function shouldKeep(name: string, include?: ReadonlySet<string>, exclude?: ReadonlySet<string>): boolean {
  if (include && !include.has(name)) return false
  return !exclude?.has(name)
}

export function scopePreset<Name extends string, Components extends ComponentRegistry = ComponentRegistry>(
  preset: Preset<Components>,
  options?: PresetScopeOptions<Name>
): Preset<Components> {
  const prefix = options?.prefix ?? ''
  const include = options?.include ? new Set<string>(options.include) : undefined
  const exclude = options?.exclude ? new Set<string>(options.exclude) : undefined
  if (!prefix && !include && !exclude) return preset

  const source: ComponentRegistry = preset.components ?? {}
  const known = new Set(Object.keys(source))
  const kept = new Map<string, string>()
  const components: ComponentRegistry = {}

  for (const [name, entry] of Object.entries(source)) {
    if (!shouldKeep(name, include, exclude)) continue
    const scoped = prefix + name
    kept.set(name, scoped)
    components[scoped] = entry
  }

  const markdown = rewriteMarkdownRoutes(preset.markdown, known, kept)
  return {
    ...preset,
    components: components as Components,
    ...(markdown !== undefined ? { markdown } : {})
  }
}

function flattenPresets(inputs: readonly PresetInput[] | undefined, seen: Set<Preset>, out: Preset[]) {
  if (!inputs) return
  for (const item of inputs) {
    if (!item) continue
    if (!isObject(item) || typeof item.name !== 'string' || !item.name) {
      throw new ContractError('presets', 'expected preset object with non-empty name')
    }
    if (seen.has(item)) continue
    seen.add(item)
    flattenPresets(item.presets, seen, out)
    out.push(item)
  }
}

export function resolvePresets(
  presets: readonly PresetInput[] | undefined,
  overrides: {
    components?: ComponentRegistry
    markdown?: MarkdownRoutes
    ui?: PresetUI
    services?: Services
    layouts?: boolean
    dialects?: DialectsConfig
  } = {}
): ResolvedPresetOptions {
  const flat: Preset[] = []
  flattenPresets(presets, new Set(), flat)

  const components: ComponentRegistry = {}
  const markdown: MarkdownRoutes = {}
  const ui: Record<string, unknown> = {}
  const services: Services = {}
  let hasMarkdown = false
  let hasUI = false
  let hasServices = false
  let layouts: boolean | undefined
  let dialects: DialectsConfig | undefined

  const mergeLayer = (layer: {
    components?: ComponentRegistry
    markdown?: MarkdownRoutes
    ui?: PresetUI
    services?: Services
    layouts?: boolean
    dialects?: DialectsConfig
  }) => {
    if (layer.components) Object.assign(components, layer.components)
    if (layer.markdown) {
      hasMarkdown = true
      Object.assign(markdown, layer.markdown)
    }
    if (layer.ui) {
      hasUI = true
      Object.assign(ui, layer.ui)
    }
    if (layer.services) {
      hasServices = true
      Object.assign(services, layer.services)
    }
    if (layer.layouts !== undefined) layouts = layer.layouts
    if (layer.dialects !== undefined) dialects = mergeDialects(dialects, layer.dialects)
  }

  for (const preset of flat) mergeLayer(preset)
  mergeLayer(overrides)

  return {
    components,
    ...(hasMarkdown ? { markdown } : {}),
    ...(hasUI ? { ui: Object.freeze(ui) } : {}),
    ...(hasServices ? { services } : {}),
    layouts: layouts ?? true,
    ...(dialects !== undefined ? { dialects } : {})
  }
}
