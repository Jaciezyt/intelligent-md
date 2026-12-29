import ts from 'typescript'
import type { Json } from '@intelligent-md/core'
import { readComponentAnnotationsFromSymbol } from './jsdoc.ts'
import { extractJsonLiteral } from './sfc.ts'
import {
  ALWAYS_SKIPPED_PROPS,
  isDeclaredOnlyInFramework,
  isFunctionCallbackType,
  propNameOf,
  unwrapExpr,
  type InspectResult,
  type InspectTarget,
  type RawEvent,
  type RawProp,
  type SlotInfo
} from './inspect-types.ts'

const VOID_HTML_ATTR_INTERFACES = new Set([
  'InputHTMLAttributes', 'ImgHTMLAttributes', 'HrHTMLAttributes', 'BrHTMLAttributes',
  'AreaHTMLAttributes', 'MetaHTMLAttributes', 'LinkHTMLAttributes', 'EmbedHTMLAttributes',
  'SourceHTMLAttributes', 'TrackHTMLAttributes', 'WbrHTMLAttributes', 'ColHTMLAttributes',
  'ParamHTMLAttributes'
])

function isVoidHtmlChildren(childrenSym: ts.Symbol, propsType: ts.Type): boolean {
  const decls = childrenSym.declarations ?? []
  if (!decls.every(d => d.getSourceFile().fileName.includes('@types/react'))) return false
  const check = (t: ts.Type): boolean => {
    const name = (t.aliasSymbol ?? t.getSymbol())?.name
    if (name && VOID_HTML_ATTR_INTERFACES.has(name)) return true
    if (t.isIntersection()) return t.types.some(check)
    return (t.getBaseTypes?.() ?? []).some(check)
  }
  return check(propsType)
}

function isInlineChildrenType(type: ts.Type): boolean {
  if (type.isUnion()) {
    const nonNullish = type.types.filter(t => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)))
    return nonNullish.length > 0 && nonNullish.every(isInlineChildrenType)
  }
  return Boolean(type.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike))
}

function findFunctionLike(decl: ts.Declaration | undefined): ts.FunctionLikeDeclaration | undefined {
  if (!decl) return undefined
  if (ts.isFunctionDeclaration(decl) || ts.isFunctionExpression(decl) || ts.isArrowFunction(decl)) return decl
  if (ts.isVariableDeclaration(decl) && decl.initializer) {
    const init = unwrapExpr(decl.initializer)
    if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init
  }
  return undefined
}

function extractReactDestructureDefaults(decl: ts.Declaration | undefined): Record<string, Json> {
  const defaults: Record<string, Json> = {}
  const param = findFunctionLike(decl)?.parameters[0]
  if (!param || !ts.isObjectBindingPattern(param.name)) return defaults
  for (const el of param.name.elements) {
    if (!el.initializer) continue
    let key: string | undefined
    if (el.propertyName) key = propNameOf(el.propertyName)
    else if (ts.isIdentifier(el.name)) key = el.name.text
    if (!key) continue
    const val = extractJsonLiteral(el.initializer)
    if (val !== undefined) defaults[key] = val
  }
  return defaults
}

function modelPropForReactEvent(eventName: string): string | undefined {
  if (eventName === 'onChange' || eventName === 'onValueChange') return 'value'
  if (eventName === 'onCheckedChange') return 'checked'
  if (eventName === 'onPressedChange') return 'pressed'
  return undefined
}

function resolveReactPropsType(type: ts.Type, checker: ts.TypeChecker): ts.Type | undefined {
  const memoInner = type.getProperty('type')
  if (memoInner && type.getProperty('$$typeof')) {
    const fromInner = resolveReactPropsType(checker.getTypeOfSymbol(memoInner), checker)
    if (fromInner) return fromInner
  }
  const callSig = type.getCallSignatures()[0]
  if (callSig) {
    const p0 = callSig.getParameters()[0]
    if (!p0) return checker.getTypeFromTypeNode(ts.factory.createTypeLiteralNode([]))
    return checker.getTypeOfSymbol(p0)
  }
  const constructSig = type.getConstructSignatures()[0]
  if (constructSig) {
    const inst = constructSig.getReturnType()
    const propsSym = inst.getProperty('props')
    if (propsSym && inst.getProperty('render')) return checker.getTypeOfSymbol(propsSym)
  }
  return undefined
}

function inspectReactSlots(propsType: ts.Type, checker: ts.TypeChecker): SlotInfo {
  const chSym = propsType.getProperty('children')
  if (!chSym) return { kind: 'none', source: 'type', named: [] }
  const chType = checker.getTypeOfSymbol(chSym)
  if (chType.flags & (ts.TypeFlags.Never | ts.TypeFlags.Undefined)) return { kind: 'none', source: 'type', named: [] }
  if (isVoidHtmlChildren(chSym, propsType)) return { kind: 'none', source: 'type', named: [] }
  if (isInlineChildrenType(chType)) return { kind: 'inline', source: 'type', named: [] }
  const fromReactTypes = (chSym.declarations ?? []).every(d => d.getSourceFile().fileName.includes('@types/react'))
  if (fromReactTypes) {
    const isPropsWithChildren = (chSym.declarations ?? []).some(d => d.parent && ts.isTypeLiteralNode(d.parent))
    return { kind: 'blocks', source: isPropsWithChildren ? 'type' : 'html-attrs', named: [] }
  }
  return { kind: 'blocks', source: 'type', named: [] }
}

export function inspectReactComponent(
  type: ts.Type,
  checker: ts.TypeChecker,
  target: InspectTarget
): InspectResult {
  const propsType = resolveReactPropsType(type, checker)
  if (!propsType) {
    return {
      ok: false,
      code: 'CONTRACT_UNAVAILABLE',
      sourceFile: target.sourceFile,
      reason: `Unable to resolve component props/slots for "${target.component}" from type "${checker.typeToString(type)}".`,
      hint: 'Provide an explicit `contract` or ensure the component is a typed Vue/React component.'
    }
  }
  if (propsType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
    return {
      ok: false,
      code: 'CONTRACT_UNAVAILABLE',
      sourceFile: target.sourceFile,
      reason: `Component "${target.component}" has untyped props (${checker.typeToString(propsType)}).`,
      hint: 'Add TypeScript prop types (or JSDoc @param types) to the component, or provide `contract` explicitly.'
    }
  }

  const defaults = extractReactDestructureDefaults(target.decl)
  const props = new Map<string, RawProp>()
  const events = new Map<string, RawEvent>()
  const slots = inspectReactSlots(propsType, checker)

  for (const sym of propsType.getProperties()) {
    const name = sym.name
    if (name === 'children' || ALWAYS_SKIPPED_PROPS.has(name) || isDeclaredOnlyInFramework(sym)) continue
    const propType = checker.getTypeOfSymbol(sym)
    const sig = /^on[A-Z]/.test(name) ? isFunctionCallbackType(propType) : undefined
    if (sig) {
      const p0 = sig.getParameters()[0]
      events.set(name, {
        targetName: name,
        payloadType: p0 ? checker.getTypeOfSymbol(p0) : undefined,
        isVoid: !p0,
        modelProp: modelPropForReactEvent(name)
      })
      continue
    }
    props.set(name, {
      name,
      type: propType,
      optional: Boolean(sym.flags & ts.SymbolFlags.Optional),
      defaultValue: defaults[name],
      symbol: sym
    })
  }

  const annotations = readComponentAnnotationsFromSymbol(target.symbol, checker, target, target.diagnostics)
  return {
    ok: true,
    blueprint: { framework: 'react', sourceFile: target.sourceFile, props, events, slots, annotations }
  }
}
