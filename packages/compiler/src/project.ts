import { dirname, isAbsolute, resolve } from 'node:path'
import ts from 'typescript'
import { parseVueSfc, type ParsedSfc } from './sfc.ts'
import type { ExtractDiagnostic, ResolvedCompilerOptions } from './types.ts'

type FileEntry = { content: string; version: number }
type SfcCacheEntry = { raw: string; parsed: ParsedSfc }

const DEFAULT_COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  allowJs: true,
  allowImportingTsExtensions: true,
  strict: true,
  noEmit: true,
  skipLibCheck: true
}

function normalizePath(filePath: string): string {
  return resolve(filePath).replace(/\\/g, '/')
}

function matchPathPattern(spec: string, pattern: string, star: number): string | undefined {
  if (star === -1) return spec === pattern ? '' : undefined
  const prefix = pattern.slice(0, star)
  const suffix = pattern.slice(star + 1)
  if (!spec.startsWith(prefix) || !spec.endsWith(suffix)) return undefined
  return spec.slice(star, spec.length - suffix.length)
}

export class ContractProject {
  private readonly root: string
  private readonly compilerOptions: ts.CompilerOptions
  private readonly rootFiles = new Set<string>()
  private readonly overrides = new Map<string, FileEntry>()
  private readonly versions = new Map<string, number>()
  private readonly sfcCache = new Map<string, SfcCacheEntry>()
  private readonly service: ts.LanguageService
  readonly startupDiagnostics: ExtractDiagnostic[] = []
  readonly usingFallbackConfig: boolean

  constructor(options: ResolvedCompilerOptions) {
    this.root = normalizePath(options.root)
    const loaded = this.loadConfig(options)
    this.compilerOptions = loaded.compilerOptions
    this.usingFallbackConfig = loaded.fallback
    for (const file of loaded.fileNames) this.rootFiles.add(normalizePath(file))
    this.service = ts.createLanguageService(this.createHost(), ts.createDocumentRegistry())
  }

  private loadConfig(options: ResolvedCompilerOptions): {
    compilerOptions: ts.CompilerOptions
    fileNames: string[]
    fallback: boolean
  } {
    const root = normalizePath(options.root)
    const explicit = options.tsconfig ? normalizePath(isAbsolute(options.tsconfig) ? options.tsconfig : resolve(root, options.tsconfig)) : undefined
    const configPath = explicit ?? ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json')

    if (explicit && !ts.sys.fileExists(explicit)) {
      this.startupDiagnostics.push({
        code: 'COMPILER_UNAVAILABLE',
        level: 'warning',
        file: explicit,
        message: `Configured tsconfig file "${explicit}" was not found; falling back to default TypeScript compiler options.`,
        hint: 'Check the `tsconfig` option passed to @intelligent-md/compiler.'
      })
      return { compilerOptions: { ...DEFAULT_COMPILER_OPTIONS }, fileNames: [], fallback: true }
    }

    if (!configPath) {
      return { compilerOptions: { ...DEFAULT_COMPILER_OPTIONS }, fileNames: [], fallback: true }
    }

    const read = ts.readConfigFile(configPath, ts.sys.readFile)
    if (read.error) {
      this.startupDiagnostics.push({
        code: 'COMPILER_UNAVAILABLE',
        level: 'warning',
        file: configPath,
        message: `Failed to read tsconfig "${configPath}": ${ts.flattenDiagnosticMessageText(read.error.messageText, '\n')}.`,
        hint: 'Fix the tsconfig syntax or pass explicit `contract` declarations.'
      })
      return { compilerOptions: { ...DEFAULT_COMPILER_OPTIONS }, fileNames: [], fallback: true }
    }

    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(configPath))
    const compilerOptions: ts.CompilerOptions = {
      ...parsed.options,
      allowJs: true,
      noEmit: true,
      skipLibCheck: true
    }
    return { compilerOptions, fileNames: parsed.fileNames, fallback: false }
  }

  private readRawFile(filePath: string): string | undefined {
    const key = normalizePath(filePath)
    const override = this.overrides.get(key)
    if (override) return override.content
    return ts.sys.readFile(key)
  }

  private fileExists(filePath: string): boolean {
    const key = normalizePath(filePath)
    return this.overrides.has(key) || ts.sys.fileExists(key)
  }

  getSfcInfo(filePath: string): ParsedSfc | undefined {
    const key = normalizePath(filePath)
    if (!key.endsWith('.vue')) return undefined
    const raw = this.readRawFile(key)
    if (raw === undefined) return undefined
    const cached = this.sfcCache.get(key)
    if (cached && cached.raw === raw) return cached.parsed
    const parsed = parseVueSfc(raw, key)
    this.sfcCache.set(key, { raw, parsed })
    return parsed
  }

  private createHost(): ts.LanguageServiceHost {
    const moduleHost: ts.ModuleResolutionHost = {
      fileExists: path => this.fileExists(path),
      readFile: path => this.readRawFile(path),
      directoryExists: dir => ts.sys.directoryExists(dir),
      getCurrentDirectory: () => ts.sys.getCurrentDirectory(),
      getDirectories: dir => ts.sys.getDirectories(dir),
      realpath: ts.sys.realpath
    }

    return {
      getScriptFileNames: () => [...this.rootFiles],
      getScriptVersion: fileName => String(this.versions.get(normalizePath(fileName)) ?? 0),
      getScriptKind: fileName => {
        if (fileName.endsWith('.vue')) return ts.ScriptKind.TS
        if (fileName.endsWith('.tsx')) return ts.ScriptKind.TSX
        if (fileName.endsWith('.jsx')) return ts.ScriptKind.JSX
        if (fileName.endsWith('.js') || fileName.endsWith('.mjs') || fileName.endsWith('.cjs')) return ts.ScriptKind.JS
        return ts.ScriptKind.TS
      },
      getScriptSnapshot: fileName => {
        const key = normalizePath(fileName)
        if (key.endsWith('.vue')) {
          const sfc = this.getSfcInfo(key)
          return sfc ? ts.ScriptSnapshot.fromString(sfc.virtualTs) : undefined
        }
        const text = this.readRawFile(key)
        return text !== undefined ? ts.ScriptSnapshot.fromString(text) : undefined
      },
      getCurrentDirectory: () => this.root,
      getCompilationSettings: () => this.compilerOptions,
      getDefaultLibFileName: opts => ts.getDefaultLibFilePath(opts),
      fileExists: path => this.fileExists(path),
      readFile: path => this.readRawFile(path),
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
      realpath: ts.sys.realpath,
      resolveModuleNameLiterals: (literals, containingFile) => {
        return literals.map(lit => {
          const spec = lit.text
          if (spec.endsWith('.vue')) {
            const candidate = this.resolveVueSpecifier(spec, containingFile)
            if (candidate) {
              return {
                resolvedModule: {
                  resolvedFileName: candidate,
                  extension: ts.Extension.Ts,
                  isExternalLibraryImport: candidate.includes('/node_modules/')
                }
              }
            }
          }
          const resolved = ts.resolveModuleName(spec, containingFile, this.compilerOptions, moduleHost)
          return { resolvedModule: resolved.resolvedModule }
        })
      }
    }
  }

  private resolveVueSpecifier(spec: string, containingFile: string): string | undefined {
    if (spec.startsWith('.')) {
      const candidate = normalizePath(resolve(dirname(containingFile), spec))
      return this.fileExists(candidate) ? candidate : undefined
    }
    const paths = this.compilerOptions.paths
    const baseUrl = this.compilerOptions.baseUrl ?? this.root
    if (paths) {
      for (const [pattern, targets] of Object.entries(paths)) {
        const star = pattern.indexOf('*')
        const matched = matchPathPattern(spec, pattern, star)
        if (matched === undefined) continue
        for (const target of targets) {
          const mapped = star === -1 ? target : target.replace('*', matched)
          const candidate = normalizePath(resolve(baseUrl, mapped))
          if (this.fileExists(candidate)) return candidate
        }
      }
    }
    const direct = normalizePath(resolve(baseUrl, spec))
    return this.fileExists(direct) ? direct : undefined
  }

  ensureFile(filePath: string, content?: string): string {
    const key = normalizePath(filePath)
    this.rootFiles.add(key)
    if (content !== undefined) {
      const prev = this.overrides.get(key)
      if (!prev || prev.content !== content) {
        const nextVersion = (this.versions.get(key) ?? 0) + 1
        this.overrides.set(key, { content, version: nextVersion })
        this.versions.set(key, nextVersion)
        if (key.endsWith('.vue')) this.sfcCache.delete(key)
      }
    }
    return key
  }

  invalidate(filePath: string) {
    const key = normalizePath(filePath)
    this.overrides.delete(key)
    this.sfcCache.delete(key)
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1)
  }

  getProgram(): ts.Program | undefined {
    return this.service.getProgram()
  }

  dispose() {
    this.service.dispose()
  }
}
