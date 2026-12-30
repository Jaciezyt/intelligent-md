import ts from 'typescript'
import type { RegistrationHints } from './extract.ts'

export const BUILTIN_CONTRACTS = new Set([
  'Card', 'Button', 'Slider', 'Stack', 'Row', 'Grid', 'Box', 'Spacer', 'Divider'
])

export function unwrap(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur)) {
    cur = cur.expression
  }
  return cur
}

export function propKeyText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text
  return undefined
}

export function locationOf(sf: ts.SourceFile, node: ts.Node): { line: number; column: number } {
  const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf))
  return { line: pos.line + 1, column: pos.character + 1 }
}

export function findObjectProperty(obj: ts.ObjectLiteralExpression, name: string): ts.ObjectLiteralElementLike | undefined {
  return obj.properties.find(p => {
    if (ts.isPropertyAssignment(p)) return propKeyText(p.name) === name
    if (ts.isShorthandPropertyAssignment(p)) return p.name.text === name
    return false
  })
}

export function getObjectPropertyExpr(prop: ts.ObjectLiteralElementLike): ts.Expression | undefined {
  if (ts.isPropertyAssignment(prop)) return prop.initializer
  if (ts.isShorthandPropertyAssignment(prop)) return prop.name
  return undefined
}

function readStringMap(obj: ts.Expression | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!obj) return out
  const unwrapped = unwrap(obj)
  if (!ts.isObjectLiteralExpression(unwrapped)) return out
  for (const prop of unwrapped.properties) {
    if (!ts.isPropertyAssignment(prop)) continue
    const key = propKeyText(prop.name)
    const val = unwrap(prop.initializer)
    if (key && (ts.isStringLiteral(val) || ts.isNoSubstitutionTemplateLiteral(val))) out[key] = val.text
  }
  return out
}

function readExprMap(obj: ts.Expression | undefined): Record<string, ts.Expression> {
  const out: Record<string, ts.Expression> = {}
  if (!obj) return out
  const unwrapped = unwrap(obj)
  if (!ts.isObjectLiteralExpression(unwrapped)) return out
  for (const prop of unwrapped.properties) {
    if (ts.isPropertyAssignment(prop)) {
      const key = propKeyText(prop.name)
      if (key) out[key] = prop.initializer
    } else if (ts.isMethodDeclaration(prop)) {
      const key = propKeyText(prop.name)
      if (key) out[key] = prop as unknown as ts.Expression
    }
  }
  return out
}

export function readRegistrationHints(obj: ts.ObjectLiteralExpression): RegistrationHints {
  const get = (name: string) => {
    const p = findObjectProperty(obj, name)
    return p ? getObjectPropertyExpr(p) : undefined
  }
  return {
    propsMap: readStringMap(get('props')),
    eventsMap: readStringMap(get('events')),
    encodeExprs: readExprMap(get('encode')),
    decodeExprs: readExprMap(get('decode'))
  }
}

export function hasContractPropertyInType(type: ts.Type, checker: ts.TypeChecker): boolean {
  const prop = type.getProperty('contract')
  if (!prop) return false
  if (!(prop.flags & ts.SymbolFlags.Optional)) return true
  return !(checker.getTypeOfSymbol(prop).flags & ts.TypeFlags.Undefined)
}

export function spreadContainsContractInAst(expr: ts.Expression, sf: ts.SourceFile): boolean {
  const unwrapped = unwrap(expr)
  if (!ts.isCallExpression(unwrapped) || !ts.isIdentifier(unwrapped.expression)) return false
  const fnName = unwrapped.expression.text
  return sf.statements.some(
    stmt => ts.isFunctionDeclaration(stmt) && stmt.name?.text === fnName && Boolean(stmt.body && /\bcontract\s*:/.test(stmt.body.getText(sf)))
  )
}

export function allEntriesHaveContractsInType(type: ts.Type, checker: ts.TypeChecker): boolean {
  const resolved = checker.getNonNullableType(type)
  if (resolved.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return false
  const indexType = resolved.getStringIndexType()
  if (indexType) return hasContractPropertyInType(indexType, checker)
  const props = resolved.getProperties()
  if (props.length === 0) return false
  return props.every(sym => BUILTIN_CONTRACTS.has(sym.name) || hasContractPropertyInType(checker.getTypeOfSymbol(sym), checker))
}

export function findLocalConstObject(sf: ts.SourceFile, name: string): ts.ObjectLiteralExpression | undefined {
  let found: ts.ObjectLiteralExpression | undefined
  function walk(node: ts.Node) {
    if (found) return
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) {
      const init = unwrap(node.initializer)
      if (ts.isObjectLiteralExpression(init)) found = init
    }
    ts.forEachChild(node, walk)
  }
  walk(sf)
  return found
}

export function collectRuntimeImportNames(sf: ts.SourceFile): Set<string> {
  const names = new Set<string>()
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
    const spec = stmt.moduleSpecifier.text
    const isRuntime = spec === '@intelligent-md/runtime' || /\/packages\/runtime\/src\/index\.ts$/.test(spec)
    if (!isRuntime || !stmt.importClause?.namedBindings || !ts.isNamedImports(stmt.importClause.namedBindings)) continue
    for (const el of stmt.importClause.namedBindings.elements) {
      const orig = el.propertyName?.text ?? el.name.text
      if (orig === 'createIntelligentMD') names.add(el.name.text)
    }
  }
  return names
}

export function isRuntimeCall(call: ts.CallExpression, importedNames: Set<string>): 'create' | 'replace' | undefined {
  if (ts.isIdentifier(call.expression) && importedNames.has(call.expression.text)) return 'create'
  if (ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'replaceComponents') return 'replace'
  return undefined
}
