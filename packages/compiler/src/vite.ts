import { resolve } from 'node:path'
import type { HmrContext, ModuleNode, Plugin, ResolvedConfig } from 'vite'
import { ContractProject } from './project.ts'
import { transformSourceFile } from './transform.ts'
import {
  formatDiagnostic,
  resolveOptions,
  type ExtractDiagnostic,
  type ResolvedCompilerOptions,
  type VitePluginOptions
} from './types.ts'

const SCRIPT_FILE_RE = /\.(?:[cm]?[jt]sx?)$/

function normalizeFile(filePath: string): string {
  return resolve(filePath).replace(/\\/g, '/')
}

function matchesPatterns(value: string, patterns: readonly (string | RegExp)[]): boolean {
  return patterns.some(p => (typeof p === 'string' ? value.includes(p) : p.test(value)))
}

function shouldInspectFile(id: string, code: string, options: VitePluginOptions): string | undefined {
  if (id.startsWith('\0')) return undefined
  const cleanId = id.split('?')[0]
  if (!SCRIPT_FILE_RE.test(cleanId) || cleanId.includes('/node_modules/')) return undefined
  if (options.include && !matchesPatterns(cleanId, options.include)) return undefined
  if (options.exclude && matchesPatterns(cleanId, options.exclude)) return undefined
  if (!code.includes('createIntelligentMD') && !code.includes('replaceComponents')) return undefined
  return normalizeFile(cleanId)
}

function reportDiagnostics(
  pluginCtx: { warn(msg: string): void; error(msg: string): never; info?: (msg: string) => void },
  diagnostics: readonly ExtractDiagnostic[]
) {
  for (const d of diagnostics) {
    const formatted = formatDiagnostic(d)
    if (d.level === 'error') {
      pluginCtx.error(formatted)
    } else if (d.level === 'warning') {
      pluginCtx.warn(formatted)
    } else if (typeof pluginCtx.info === 'function') {
      pluginCtx.info(formatted)
    }
  }
}

export function intelligentMDContracts(options: VitePluginOptions = {}): Plugin {
  let resolved: ResolvedCompilerOptions = resolveOptions(options)
  let project: ContractProject | undefined
  let isBuild = false
  // depFile -> Set<registryFile>
  const dependents = new Map<string, Set<string>>()
  // registryFile -> Set<depFile>
  const registryDeps = new Map<string, Set<string>>()

  function getProject(): ContractProject {
    if (!project) project = new ContractProject(resolved)
    return project
  }

  function updateDeps(registryFile: string, nextDeps: readonly string[]) {
    const prev = registryDeps.get(registryFile)
    if (prev) {
      for (const dep of prev) {
        const set = dependents.get(dep)
        set?.delete(registryFile)
        if (set && set.size === 0) dependents.delete(dep)
      }
    }
    const nextSet = new Set(nextDeps.map(normalizeFile))
    registryDeps.set(registryFile, nextSet)
    for (const dep of nextSet) {
      let set = dependents.get(dep)
      if (!set) {
        set = new Set()
        dependents.set(dep, set)
      }
      set.add(registryFile)
    }
  }

  return {
    name: 'intelligent-md:contracts',
    enforce: 'pre',

    configResolved(config: ResolvedConfig) {
      isBuild = config.command === 'build'
      resolved = resolveOptions({ ...options, root: options.root ?? config.root })
      if (project) {
        project.dispose()
        project = undefined
      }
    },

    transform(code, id) {
      const file = shouldInspectFile(id, code, options)
      if (!file) return null
      const result = transformSourceFile(file, code, getProject(), resolved)
      updateDeps(file, result.dependencies)
      for (const dep of result.dependencies) {
        if (typeof this.addWatchFile === 'function') this.addWatchFile(dep)
      }
      reportDiagnostics(this, result.diagnostics)
      if (!result.changed) return null
      return { code: result.code, map: null }
    },

    handleHotUpdate(ctx: HmrContext): ModuleNode[] | void {
      if (!project) return
      const changedFile = normalizeFile(ctx.file)
      project.invalidate(changedFile)
      const affectedRegistries = dependents.get(changedFile)
      if (!affectedRegistries || affectedRegistries.size === 0) return
      const extra: ModuleNode[] = []
      for (const regFile of affectedRegistries) {
        project.invalidate(regFile)
        const mods = ctx.server.moduleGraph.getModulesByFile(regFile)
        if (!mods) continue
        for (const mod of mods) {
          ctx.server.moduleGraph.invalidateModule(mod)
          if (!ctx.modules.includes(mod)) extra.push(mod)
        }
      }
      if (extra.length > 0) return [...ctx.modules, ...extra]
    },

    closeBundle() {
      if (isBuild && project) {
        project.dispose()
        project = undefined
      }
    }
  }
}
