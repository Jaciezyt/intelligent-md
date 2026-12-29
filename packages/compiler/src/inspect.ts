import ts from 'typescript'
import type { ContractProject } from './project.ts'
import { inspectReactComponent } from './inspect-react.ts'
import { unwrapExpr, type InspectResult, type InspectTarget } from './inspect-types.ts'
import { inspectVueSfc } from './inspect-sfc.ts'
import { inspectVueComponent } from './inspect-vue.ts'
import type { ExtractDiagnostic } from './types.ts'

export type { ComponentBlueprint, InspectResult, RawEvent, RawProp, SlotInfo } from './inspect-types.ts'

export type InspectRequest = {
  expr: ts.Expression
  componentName: string
  file: string
  checker: ts.TypeChecker
  project: ContractProject
  diagnostics: ExtractDiagnostic[]
}

function resolveDeclarationNode(expr: ts.Expression, checker: ts.TypeChecker) {
  const unwrapped = unwrapExpr(expr)
  let sym = ts.isIdentifier(unwrapped) && ts.isShorthandPropertyAssignment(unwrapped.parent) && unwrapped.parent.name === unwrapped
    ? checker.getShorthandAssignmentValueSymbol(unwrapped.parent)
    : checker.getSymbolAtLocation(unwrapped)
  if (sym && (sym.flags & ts.SymbolFlags.Alias)) sym = checker.getAliasedSymbol(sym)
  const decl = sym?.valueDeclaration ?? sym?.declarations?.[0]
  return { symbol: sym, decl, sourceFile: decl?.getSourceFile().fileName }
}

export function inspectComponentExpression(req: InspectRequest): InspectResult {
  const { expr, componentName, file, checker, project, diagnostics } = req
  const unwrapped = unwrapExpr(expr)
  if (unwrapped.kind === ts.SyntaxKind.NullKeyword) {
    return {
      ok: false,
      code: 'CONTRACT_UNAVAILABLE',
      reason: `Cannot auto-generate contract for "${componentName}" because \`component\` is null.`,
      hint: 'Provide `contract` explicitly for null/fallback-only registrations.'
    }
  }
  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return {
      ok: false,
      code: 'CONTRACT_UNAVAILABLE',
      reason: `Cannot auto-generate contract for "${componentName}" from native HTML tag "${unwrapped.text}".`,
      hint: 'Native HTML tags have no logical component contract; provide `contract` explicitly.'
    }
  }

  const type = checker.getTypeAtLocation(unwrapped)
  const { symbol, decl, sourceFile } = resolveDeclarationNode(unwrapped, checker)
  if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never | ts.TypeFlags.Void)) {
    return {
      ok: false,
      code: 'CONTRACT_UNAVAILABLE',
      sourceFile,
      reason: `Cannot auto-generate contract for "${componentName}": resolved component type is "${checker.typeToString(type)}".`,
      hint: 'Ensure the component import resolves with TypeScript types, or provide `contract` explicitly.'
    }
  }

  const target: InspectTarget = { decl, symbol, sourceFile, component: componentName, file, diagnostics }
  const sfcMarker = type.getProperty('__imd_sfc__')
  if (sfcMarker) {
    const sfcFile = sfcMarker.declarations?.[0]?.getSourceFile().fileName ?? sourceFile
    const sfc = sfcFile ? project.getSfcInfo(sfcFile) : undefined
    if (!sfc) {
      return {
        ok: false,
        code: 'SFC_UNAVAILABLE',
        sourceFile: sfcFile,
        reason: `Vue SFC metadata for "${componentName}" could not be loaded.`,
        hint: 'Verify the .vue file exists and is readable, or provide `contract` explicitly.'
      }
    }
    return inspectVueSfc(checker.getTypeOfSymbol(sfcMarker), sfc, checker, target)
  }

  const vueBlueprint = inspectVueComponent(type, checker, target)
  if (vueBlueprint) return { ok: true, blueprint: vueBlueprint }
  return inspectReactComponent(type, checker, target)
}
