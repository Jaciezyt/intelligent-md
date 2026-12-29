import { readFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import ts from 'typescript'
import { buildContractFromBlueprint, EMPTY_HINTS } from './extract.ts'
import { inspectComponentExpression } from './inspect.ts'
import { ContractProject } from './project.ts'
import { transformSourceFile } from './transform.ts'
import {
  resolveOptions,
  type CompilerOptions,
  type ExtractComponentResult,
  type ExtractDiagnostic,
  type ResolvedCompilerOptions,
  type TransformResult
} from './types.ts'

export { intelligentMDContracts } from './vite.ts'
export { formatDiagnostic } from './types.ts'
export type {
  CompilerOptions,
  DiagnosticCode,
  DiagnosticLevel,
  ExtractComponentResult,
  ExtractDiagnostic,
  ExtractedRegistration,
  LogicalContract,
  TransformResult,
  VitePluginOptions
} from './types.ts'

function inferDefaultComponentName(filePath: string, exportName: string): string {
  if (exportName !== 'default') return exportName
  const base = basename(filePath, extname(filePath))
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(base) ? base : 'Component'
}

function findRefExpr(sf: ts.SourceFile): ts.Expression | undefined {
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue
    const decl = stmt.declarationList.declarations.find(
      d => ts.isIdentifier(d.name) && d.name.text === '__imd_ref'
    )
    if (decl?.initializer) return decl.initializer
  }
  return undefined
}

function emitDiagnostics(diagnostics: readonly ExtractDiagnostic[], resolved: ResolvedCompilerOptions) {
  for (const d of diagnostics) resolved.onDiagnostic?.(d)
}

function extractExportedComponent(
  project: ContractProject,
  resolved: ResolvedCompilerOptions,
  filePath: string,
  exportName: string,
  componentName: string
): ExtractComponentResult {
  const diagnostics: ExtractDiagnostic[] = [...project.startupDiagnostics]
  const targetPath = resolve(resolved.root, filePath).replace(/\\/g, '/')
  const probePath = targetPath + '.__imd_probe__.ts'
  const importLine = exportName === 'default'
    ? `import __imd_target from ${JSON.stringify(targetPath)}\nexport const __imd_ref = __imd_target\n`
    : `import { ${exportName} as __imd_target } from ${JSON.stringify(targetPath)}\nexport const __imd_ref = __imd_target\n`

  project.ensureFile(probePath, importLine)
  const program = project.getProgram()
  const sf = program?.getSourceFile(probePath)
  const refExpr = sf ? findRefExpr(sf) : undefined
  if (!program || !refExpr) {
    diagnostics.push({
      code: program ? 'CONTRACT_UNAVAILABLE' : 'COMPILER_UNAVAILABLE',
      level: resolved.onUnavailable === 'error' ? 'error' : 'warning',
      component: componentName,
      file: targetPath,
      message: program
        ? `Could not locate export "${exportName}" from "${targetPath}".`
        : `TypeScript program could not load "${targetPath}".`
    })
    emitDiagnostics(diagnostics, resolved)
    return { diagnostics }
  }

  const checker = program.getTypeChecker()
  const inspected = inspectComponentExpression({
    expr: refExpr,
    componentName,
    file: targetPath,
    checker,
    project,
    diagnostics
  })
  if (!inspected.ok) {
    if (resolved.onUnavailable !== 'silent') {
      diagnostics.push({
        code: inspected.code,
        level: resolved.onUnavailable === 'error' ? 'error' : 'warning',
        component: componentName,
        file: targetPath,
        message: inspected.reason,
        hint: inspected.hint
      })
    }
    emitDiagnostics(diagnostics, resolved)
    return { diagnostics }
  }

  const built = buildContractFromBlueprint({
    component: componentName,
    blueprint: inspected.blueprint,
    file: targetPath,
    checker,
    hints: EMPTY_HINTS,
    options: resolved,
    diagnostics
  })
  emitDiagnostics(built.diagnostics, resolved)
  return built
}

export type ContractExtractor = {
  transform(filePath: string, code?: string): TransformResult
  extractComponent(filePath: string, exportName?: string, componentName?: string): ExtractComponentResult
  invalidate(filePath: string): void
  dispose(): void
}

export function createContractExtractor(options: CompilerOptions = {}): ContractExtractor {
  const resolved = resolveOptions(options)
  const project = new ContractProject(resolved)

  return {
    transform(filePath: string, code?: string): TransformResult {
      const targetPath = resolve(resolved.root, filePath)
      const source = code ?? readFileSync(targetPath, 'utf8')
      return transformSourceFile(targetPath, source, project, resolved)
    },
    extractComponent(
      filePath: string,
      exportName = 'default',
      componentName = inferDefaultComponentName(filePath, exportName)
    ): ExtractComponentResult {
      return extractExportedComponent(project, resolved, filePath, exportName, componentName)
    },
    invalidate(filePath: string) {
      project.invalidate(resolve(resolved.root, filePath))
    },
    dispose() {
      project.dispose()
    }
  }
}

export function transformSource(filePath: string, code: string, options: CompilerOptions = {}): TransformResult {
  const extractor = createContractExtractor(options)
  try {
    return extractor.transform(filePath, code)
  } finally {
    extractor.dispose()
  }
}

export function extractComponentContract(
  filePath: string,
  exportName = 'default',
  options: CompilerOptions & { name?: string } = {}
): ExtractComponentResult {
  const extractor = createContractExtractor(options)
  try {
    return extractor.extractComponent(filePath, exportName, options.name)
  } finally {
    extractor.dispose()
  }
}
