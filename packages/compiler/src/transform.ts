import ts from 'typescript'
import { buildContractFromBlueprint, EMPTY_HINTS, type RegistrationHints } from './extract.ts'
import { inspectComponentExpression } from './inspect.ts'
import type { ContractProject } from './project.ts'
import {
  allEntriesHaveContractsInType,
  BUILTIN_CONTRACTS,
  collectRuntimeImportNames,
  findLocalConstObject,
  findObjectProperty,
  getObjectPropertyExpr,
  hasContractPropertyInType,
  isRuntimeCall,
  locationOf,
  propKeyText,
  readRegistrationHints,
  spreadContainsContractInAst,
  unwrap
} from './transform-helpers.ts'
import type {
  ExtractDiagnostic,
  ExtractedRegistration,
  ResolvedCompilerOptions,
  TransformResult
} from './types.ts'

type TextEdit = { start: number; end: number; replacement: string }

type TransformContext = {
  sf: ts.SourceFile
  file: string
  checker: ts.TypeChecker
  project: ContractProject
  options: ResolvedCompilerOptions
  edits: TextEdit[]
  injected: Record<string, ExtractedRegistration>
  dependencies: Set<string>
  diagnostics: ExtractDiagnostic[]
}

function formatRegistrationPatch(reg: ExtractedRegistration): string {
  const parts = [`contract: ${JSON.stringify(reg.contract)}`]
  if (reg.events && Object.keys(reg.events).length > 0) parts.push(`events: ${JSON.stringify(reg.events)}`)
  return parts.join(', ')
}

function buildObjectInsertEdit(obj: ts.ObjectLiteralExpression, patch: string, sf: ts.SourceFile): TextEdit {
  const closePos = obj.getEnd() - 1
  const beforeClose = sf.text.slice(obj.getStart(sf), closePos)
  const needsComma = obj.properties.length > 0 && !/,\s*$/.test(beforeClose)
  return { start: closePos, end: closePos, replacement: `${needsComma ? ', ' : ' '}${patch} ` }
}

function reportUnavailable(
  ctx: TransformContext,
  node: ts.Node,
  info: { code: 'CONTRACT_UNAVAILABLE' | 'SPREAD_UNAVAILABLE' | 'DYNAMIC_KEY_UNAVAILABLE' | 'SFC_UNAVAILABLE'; component?: string; message: string; hint?: string }
) {
  if (ctx.options.onUnavailable === 'silent') return
  const loc = locationOf(ctx.sf, node)
  ctx.diagnostics.push({
    code: info.code,
    level: ctx.options.onUnavailable === 'error' ? 'error' : 'warning',
    component: info.component,
    file: ctx.file,
    line: loc.line,
    column: loc.column,
    message: info.message,
    hint: info.hint
  })
}

function extractAndRecord(
  ctx: TransformContext,
  node: ts.Node,
  name: string,
  compExpr: ts.Expression,
  hints: RegistrationHints
): ExtractedRegistration | undefined {
  const inspected = inspectComponentExpression({
    expr: compExpr,
    componentName: name,
    file: ctx.file,
    checker: ctx.checker,
    project: ctx.project,
    diagnostics: ctx.diagnostics
  })
  if (!inspected.ok) {
    reportUnavailable(ctx, node, { code: inspected.code, component: name, message: inspected.reason, hint: inspected.hint })
    return undefined
  }
  const built = buildContractFromBlueprint({
    component: name,
    blueprint: inspected.blueprint,
    file: ctx.file,
    checker: ctx.checker,
    hints,
    options: ctx.options,
    diagnostics: ctx.diagnostics
  })
  if (!built.registration) return undefined
  ctx.injected[name] = built.registration
  if (built.registration.sourceFile) ctx.dependencies.add(built.registration.sourceFile)
  return built.registration
}

function objectAlreadyHasContract(
  ctx: TransformContext,
  init: ts.ObjectLiteralExpression
): boolean {
  if (findObjectProperty(init, 'contract')) return true
  if (hasContractPropertyInType(ctx.checker.getTypeAtLocation(init), ctx.checker)) return true
  return init.properties.some(
    p => ts.isSpreadAssignment(p)
      && (hasContractPropertyInType(ctx.checker.getTypeAtLocation(p.expression), ctx.checker)
        || spreadContainsContractInAst(p.expression, ctx.sf))
  )
}

function processObjectRegistration(
  ctx: TransformContext,
  prop: ts.PropertyAssignment,
  name: string,
  init: ts.ObjectLiteralExpression
): boolean {
  if (objectAlreadyHasContract(ctx, init)) return true
  const compProp = findObjectProperty(init, 'component')
  if (compProp) {
    const compExpr = getObjectPropertyExpr(compProp)
    if (!compExpr) return true
    const reg = extractAndRecord(ctx, prop, name, compExpr, readRegistrationHints(init))
    if (reg) ctx.edits.push(buildObjectInsertEdit(init, formatRegistrationPatch(reg), ctx.sf))
    return true
  }
  return false
}

function processPropertyAssignment(ctx: TransformContext, prop: ts.PropertyAssignment) {
  if (ts.isComputedPropertyName(prop.name)) {
    reportUnavailable(ctx, prop, {
      code: 'DYNAMIC_KEY_UNAVAILABLE',
      message: `Computed component key "${prop.name.getText(ctx.sf)}" cannot be statically analyzed for auto-contract generation.`,
      hint: 'Use a static property name or provide `contract` explicitly.'
    })
    return
  }
  const name = propKeyText(prop.name)
  if (!name || BUILTIN_CONTRACTS.has(name)) return

  const init = unwrap(prop.initializer)
  if (ts.isObjectLiteralExpression(init)) {
    if (processObjectRegistration(ctx, prop, name, init)) return
  } else {
    const initType = ctx.checker.getTypeAtLocation(init)
    if (hasContractPropertyInType(initType, ctx.checker) || spreadContainsContractInAst(init, ctx.sf)) return
  }

  const reg = extractAndRecord(ctx, prop, name, init, EMPTY_HINTS)
  if (!reg) return
  const exprText = ctx.sf.text.slice(prop.initializer.getStart(ctx.sf), prop.initializer.getEnd())
  ctx.edits.push({
    start: prop.initializer.getStart(ctx.sf),
    end: prop.initializer.getEnd(),
    replacement: `{ component: ${exprText}, ${formatRegistrationPatch(reg)} }`
  })
}

function processRegistrationEntry(
  ctx: TransformContext,
  prop: ts.ObjectLiteralElementLike,
  visited: Set<ts.ObjectLiteralExpression>
) {
  if (ts.isSpreadAssignment(prop)) {
    const spreadLocal = resolveLocalTargetObject(ctx.sf, prop.expression)
    if (spreadLocal) {
      if (!visited.has(spreadLocal)) {
        visited.add(spreadLocal)
        for (const item of spreadLocal.properties) processRegistrationEntry(ctx, item, visited)
      }
      return
    }
    if (!allEntriesHaveContractsInType(ctx.checker.getTypeAtLocation(prop.expression), ctx.checker)) {
      reportUnavailable(ctx, prop, {
        code: 'SPREAD_UNAVAILABLE',
        message: `Spread "${prop.expression.getText(ctx.sf)}" in \`components\` cannot be statically verified for missing contracts.`,
        hint: 'Ensure spread entries include explicit `contract` declarations or register components directly.'
      })
    }
    return
  }
  if (ts.isShorthandPropertyAssignment(prop)) {
    const name = prop.name.text
    if (BUILTIN_CONTRACTS.has(name)) return
    const reg = extractAndRecord(ctx, prop, name, prop.name, EMPTY_HINTS)
    if (reg) {
      ctx.edits.push({
        start: prop.getStart(ctx.sf),
        end: prop.getEnd(),
        replacement: `${name}: { component: ${name}, ${formatRegistrationPatch(reg)} }`
      })
    }
    return
  }
  if (ts.isPropertyAssignment(prop)) processPropertyAssignment(ctx, prop)
}

function applyEdits(source: string, edits: readonly TextEdit[]): string {
  let out = source
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end)
  }
  return out
}

function resolveLocalTargetObject(
  sf: ts.SourceFile,
  expr: ts.Expression
): ts.ObjectLiteralExpression | undefined {
  const unwrapped = unwrap(expr)
  if (ts.isObjectLiteralExpression(unwrapped)) return unwrapped
  if (ts.isIdentifier(unwrapped)) return findLocalConstObject(sf, unwrapped.text)
  return undefined
}

function processComponentsTarget(
  ctx: TransformContext,
  expr: ts.Expression,
  visited: Set<ts.ObjectLiteralExpression>
) {
  const targetObj = resolveLocalTargetObject(ctx.sf, expr)
  if (targetObj) {
    if (visited.has(targetObj)) return
    visited.add(targetObj)
    for (const prop of targetObj.properties) processRegistrationEntry(ctx, prop, visited)
    return
  }
  if (!allEntriesHaveContractsInType(ctx.checker.getTypeAtLocation(unwrap(expr)), ctx.checker)) {
    reportUnavailable(ctx, expr, {
      code: 'CONTRACT_UNAVAILABLE',
      message: `\`components\` expression "${expr.getText(ctx.sf)}" is not a local object literal; compile-time auto-contract generation is unavailable here.`,
      hint: 'Define the `components` object literal in this module, or provide `contract` explicitly on each component.'
    })
  }
}

function findComponentsExprInCall(call: ts.CallExpression, runtimeImports: Set<string>): ts.Expression | undefined {
  const kind = isRuntimeCall(call, runtimeImports)
  if (!kind || !call.arguments[0]) return undefined
  if (kind === 'replace') return call.arguments[0]
  const arg0 = unwrap(call.arguments[0])
  if (!ts.isObjectLiteralExpression(arg0)) return undefined
  const compProp = findObjectProperty(arg0, 'components')
  return compProp ? getObjectPropertyExpr(compProp) : undefined
}

export function transformSourceFile(
  filePath: string,
  code: string,
  project: ContractProject,
  options: ResolvedCompilerOptions
): TransformResult {
  const diagnostics: ExtractDiagnostic[] = [...project.startupDiagnostics]
  const normalized = project.ensureFile(filePath, code)
  const program = project.getProgram()
  const sf = program?.getSourceFile(normalized)
  if (!program || !sf) {
    diagnostics.push({
      code: 'COMPILER_UNAVAILABLE',
      level: options.onUnavailable === 'error' ? 'error' : 'warning',
      file: normalized,
      message: 'TypeScript program could not load source file for compile-time contract generation.',
      hint: 'Check your tsconfig.json or provide `contract` explicitly.'
    })
    return { code, changed: false, injected: {}, dependencies: [], diagnostics }
  }

  const runtimeImports = collectRuntimeImportNames(sf)
  const ctx: TransformContext = {
    sf,
    file: normalized,
    checker: program.getTypeChecker(),
    project,
    options,
    edits: [],
    injected: {},
    dependencies: new Set(),
    diagnostics
  }
  const visited = new Set<ts.ObjectLiteralExpression>()

  function walk(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const compExpr = findComponentsExprInCall(node, runtimeImports)
      if (compExpr) processComponentsTarget(ctx, compExpr, visited)
    }
    ts.forEachChild(node, walk)
  }

  walk(sf)
  for (const d of diagnostics) options.onDiagnostic?.(d)
  const changed = ctx.edits.length > 0
  return {
    code: changed ? applyEdits(code, ctx.edits) : code,
    changed,
    injected: ctx.injected,
    dependencies: [...ctx.dependencies],
    diagnostics
  }
}
