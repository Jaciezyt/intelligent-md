import type { ComponentContract } from '@intelligent-md/core'

export type LogicalContract = Omit<
  ComponentContract,
  'name' | 'actions' | 'services' | 'requires' | 'layout' | 'preview'
>

export type DiagnosticLevel = 'warning' | 'error' | 'info'

export type DiagnosticCode =
  | 'CONTRACT_UNAVAILABLE'
  | 'SPREAD_UNAVAILABLE'
  | 'DYNAMIC_KEY_UNAVAILABLE'
  | 'SFC_UNAVAILABLE'
  | 'UNSUPPORTED_PROP_TYPE'
  | 'RESERVED_PROP_SKIPPED'
  | 'DUPLICATE_PROP_ALIAS'
  | 'SLOTS_INDETERMINATE'
  | 'NAMED_SLOTS_IGNORED'
  | 'EVENT_NOT_SERIALIZABLE'
  | 'CONVERTER_UNTYPED'
  | 'INVALID_ANNOTATION'
  | 'COMPILER_UNAVAILABLE'

export type ExtractDiagnostic = {
  code: DiagnosticCode
  level: DiagnosticLevel
  component?: string
  field?: string
  file: string
  line?: number
  column?: number
  message: string
  hint?: string
}

export type ExtractedRegistration = {
  name: string
  contract: LogicalContract
  /** Optional target event mappings inferred for v-model / controlled callbacks. */
  events?: Record<string, string>
  /** Resolved declaration file of the analyzed component, if available. */
  sourceFile?: string
}

export type ExtractComponentResult = {
  registration?: ExtractedRegistration
  diagnostics: ExtractDiagnostic[]
}

export type TransformResult = {
  code: string
  changed: boolean
  injected: Record<string, ExtractedRegistration>
  dependencies: string[]
  diagnostics: ExtractDiagnostic[]
}

export type CompilerOptions = {
  /** Explicit tsconfig.json path; auto-discovered from `root` when omitted. */
  tsconfig?: string
  /** Project root used for tsconfig discovery and path resolution. Defaults to `process.cwd()`. */
  root?: string
  /** Behavior when a component without `contract` cannot be statically analyzed. Default: `'warn'`. */
  onUnavailable?: 'warn' | 'error' | 'silent'
  /** Fallback `content` when slot/children usage cannot be statically proven. Default: `'none'`. */
  defaultContent?: 'none' | 'inline' | 'blocks'
  /** Populate `contract.description` from the component JSDoc summary. Default: `true`. */
  includeDescription?: boolean
  /** Emit warnings for skipped props, named slots, or indeterminate slots. Default: `true`. */
  warnPartial?: boolean
  /** Optional callback receiving every diagnostic produced during analysis. */
  onDiagnostic?: (diagnostic: ExtractDiagnostic) => void
}

export type VitePluginOptions = CompilerOptions & {
  /** Only inspect files matching at least one pattern. */
  include?: readonly (string | RegExp)[]
  /** Skip files matching any pattern. */
  exclude?: readonly (string | RegExp)[]
}

export type ResolvedCompilerOptions = {
  tsconfig?: string
  root: string
  onUnavailable: 'warn' | 'error' | 'silent'
  defaultContent: 'none' | 'inline' | 'blocks'
  includeDescription: boolean
  warnPartial: boolean
  onDiagnostic?: (diagnostic: ExtractDiagnostic) => void
}

export function resolveOptions(options: CompilerOptions = {}): ResolvedCompilerOptions {
  return {
    tsconfig: options.tsconfig,
    root: options.root ?? process.cwd(),
    onUnavailable: options.onUnavailable ?? 'warn',
    defaultContent: options.defaultContent ?? 'none',
    includeDescription: options.includeDescription ?? true,
    warnPartial: options.warnPartial ?? true,
    onDiagnostic: options.onDiagnostic
  }
}

export function formatDiagnostic(d: ExtractDiagnostic): string {
  const col = d.column !== undefined ? ':' + d.column : ''
  const loc = d.line !== undefined ? `${d.file}:${d.line}${col}` : d.file
  let target = ''
  if (d.component) target = d.field ? `${d.component}.${d.field}` : d.component
  const scope = target ? ` (${target})` : ''
  const hint = d.hint ? ` Hint: ${d.hint}` : ''
  return `[intelligent-md/compiler] ${d.code}${scope} at ${loc}: ${d.message}${hint}`
}
