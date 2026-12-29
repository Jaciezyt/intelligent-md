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
  type ComponentBlueprint,
  type InspectTarget,
  type RawEvent,
  type RawProp,
  type SlotInfo
} from './inspect-types.ts'

function findComponentOptionsObject(decl: ts.Declaration | undefined): ts.ObjectLiteralExpression | undefined {
  if (!decl) return undefined
  if (ts.isObjectLiteralExpression(decl)) return decl
  if (!ts.isVariableDeclaration(decl) || !decl.initializer) return undefined
  const init = unwrapExpr(decl.initializer)
  if (ts.isObjectLiteralExpression(init)) return init
  if (ts.isCallExpression(init) && init.arguments[0] && ts.isObjectLiteralExpression(init.arguments[0])) {
    return init.arguments[0]
  }
  return undefined
}

function collectDefineComponentPropDefaults(propsObj: ts.ObjectLiteralExpression, defaults: Record<string, Json>) {
  for (const p of propsObj.properties) {
    if (!ts.isPropertyAssignment(p) || !ts.isObjectLiteralExpression(p.initializer)) continue
    const key = propNameOf(p.name)
    if (!key) continue
    const defProp = p.initializer.properties.find(
      sp => ts.isPropertyAssignment(sp) && ts.isIdentifier(sp.name) && sp.name.text === 'default'
    )
    if (!defProp || !ts.isPropertyAssignment(defProp)) continue
    const val = extractJsonLiteral(defProp.initializer)
    if (val !== undefined) defaults[key] = val
  }
}

function extractDefineComponentAstInfo(decl: ts.Declaration | undefined) {
  const defaults: Record<string, Json> = {}
  let usesDefaultSlot = false
  const obj = findComponentOptionsObject(decl)
  if (!obj) return { defaults, usesDefaultSlot }
  for (const prop of obj.properties) {
    if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && prop.name.text === 'props' && ts.isObjectLiteralExpression(prop.initializer)) {
      collectDefineComponentPropDefaults(prop.initializer, defaults)
    }
    const isSetupOrRender = (ts.isMethodDeclaration(prop) || ts.isPropertyAssignment(prop))
      && ts.isIdentifier(prop.name)
      && (prop.name.text === 'setup' || prop.name.text === 'render')
    if (isSetupOrRender && /\bslots\s*\.\s*default\b|\$slots\s*\.\s*default\b|\bslots\s*\[\s*['"]default['"]\s*\]/.test(prop.getText())) {
      usesDefaultSlot = true
    }
  }
  return { defaults, usesDefaultSlot }
}

export function collectVueEmitSignatures(emitType: ts.Type, checker: ts.TypeChecker, events: Map<string, RawEvent>) {
  for (const sig of emitType.getCallSignatures()) {
    const params = sig.getParameters()
    if (params.length === 0) continue
    const firstType = checker.getTypeOfSymbol(params[0])
    if (!firstType.isStringLiteral()) continue
    const targetName = firstType.value
    const payloadParam = params[1]
    const payloadType = payloadParam ? checker.getTypeOfSymbol(payloadParam) : undefined
    const isRestAny = Boolean(
      payloadParam?.valueDeclaration
      && ts.isParameter(payloadParam.valueDeclaration)
      && payloadParam.valueDeclaration.dotDotDotToken
      && payloadType
      && checker.isArrayType(payloadType)
    )
    events.set(targetName, {
      targetName,
      payloadType: isRestAny ? undefined : payloadType,
      isVoid: !payloadParam,
      modelProp: targetName.startsWith('update:') ? targetName.slice('update:'.length) : undefined
    })
  }
}

function inspectVueSlotsType(slotsType: ts.Type | undefined, astUsesDefault: boolean, isLocal: boolean): SlotInfo {
  if (!slotsType) {
    if (astUsesDefault) return { kind: 'blocks', source: 'ast', named: [] }
    return isLocal
      ? { kind: 'none', source: 'ast', named: [] }
      : { kind: 'indeterminate', source: 'indeterminate', named: [] }
  }
  const props = slotsType.getProperties().map(p => p.name)
  if (props.length > 0) {
    return {
      kind: props.includes('default') ? 'blocks' : 'none',
      source: 'type',
      named: props.filter(n => n !== 'default')
    }
  }
  if (astUsesDefault) return { kind: 'blocks', source: 'ast', named: [] }
  if (slotsType.getStringIndexType() && !isLocal) {
    return {
      kind: 'indeterminate',
      source: 'indeterminate',
      named: [],
      reason: 'Component $slots uses an open index signature; slot usage cannot be proven statically.'
    }
  }
  return { kind: 'none', source: isLocal ? 'ast' : 'type', named: [] }
}

function registerVueCallbackProp(name: string, propType: ts.Type, checker: ts.TypeChecker, events: Map<string, RawEvent>): boolean {
  if (name.startsWith('onUpdate:')) {
    const targetName = 'update:' + name.slice('onUpdate:'.length)
    if (!events.has(targetName)) {
      const p0 = isFunctionCallbackType(propType)?.getParameters()[0]
      const payloadType = p0 ? checker.getTypeOfSymbol(p0) : undefined
      events.set(targetName, {
        targetName,
        payloadType: payloadType && !(payloadType.flags & ts.TypeFlags.Any) ? payloadType : undefined,
        isVoid: !p0,
        modelProp: name.slice('onUpdate:'.length)
      })
    }
    return true
  }
  const sig = /^on[A-Z]/.test(name) ? isFunctionCallbackType(propType) : undefined
  if (!sig) return false
  const targetName = name[2].toLowerCase() + name.slice(3)
  if (!events.has(targetName)) {
    const p0 = sig.getParameters()[0]
    events.set(targetName, {
      targetName,
      payloadType: p0 ? checker.getTypeOfSymbol(p0) : undefined,
      isVoid: !p0
    })
  }
  return true
}

function collectVueProps(
  propsType: ts.Type,
  checker: ts.TypeChecker,
  defaults: Record<string, Json>,
  props: Map<string, RawProp>,
  events: Map<string, RawEvent>
) {
  for (const sym of propsType.getProperties()) {
    const name = sym.name
    if (ALWAYS_SKIPPED_PROPS.has(name) || name.startsWith('onVnode') || isDeclaredOnlyInFramework(sym)) continue
    const propType = checker.getTypeOfSymbol(sym)
    if (registerVueCallbackProp(name, propType, checker, events)) continue
    props.set(name, {
      name,
      type: propType,
      optional: Boolean(sym.flags & ts.SymbolFlags.Optional),
      defaultValue: defaults[name],
      symbol: sym
    })
  }
}

function resolveConstructVueTypes(type: ts.Type, checker: ts.TypeChecker) {
  const constructSig = type.getConstructSignatures()[0]
  if (!constructSig) return undefined
  const inst = constructSig.getReturnType()
  const pSym = inst.getProperty('$props')
  if (!pSym) return undefined
  const sSym = inst.getProperty('$slots')
  const eSym = inst.getProperty('$emit')
  return {
    propsType: checker.getTypeOfSymbol(pSym),
    slotsType: sSym ? checker.getTypeOfSymbol(sSym) : undefined,
    emitType: eSym ? checker.getTypeOfSymbol(eSym) : undefined
  }
}

function resolveVolarVueTypes(type: ts.Type, checker: ts.TypeChecker) {
  const callSig = type.getCallSignatures()[0]
  const p0 = callSig?.getParameters()[0]
  const p1 = callSig?.getParameters()[1]
  if (!p0 || (p0.name !== '__VLS_props' && p1?.name !== '__VLS_ctx')) return undefined
  const ctxType = p1 ? checker.getTypeOfSymbol(p1) : undefined
  const sSym = ctxType?.getProperty('slots')
  const eSym = ctxType?.getProperty('emit')
  return {
    propsType: checker.getTypeOfSymbol(p0),
    slotsType: sSym ? checker.getTypeOfSymbol(sSym) : undefined,
    emitType: eSym ? checker.getTypeOfSymbol(eSym) : undefined
  }
}

export function inspectVueComponent(
  type: ts.Type,
  checker: ts.TypeChecker,
  target: InspectTarget
): ComponentBlueprint | undefined {
  const resolved = resolveConstructVueTypes(type, checker) ?? resolveVolarVueTypes(type, checker)
  if (!resolved) return undefined
  const isLocal = Boolean(target.sourceFile && !target.sourceFile.includes('/node_modules/'))
  const ast = extractDefineComponentAstInfo(target.decl)
  const props = new Map<string, RawProp>()
  const events = new Map<string, RawEvent>()
  if (resolved.emitType) collectVueEmitSignatures(resolved.emitType, checker, events)
  collectVueProps(resolved.propsType, checker, ast.defaults, props, events)
  const slots = inspectVueSlotsType(resolved.slotsType, ast.usesDefaultSlot, isLocal)
  const annotations = readComponentAnnotationsFromSymbol(target.symbol, checker, target, target.diagnostics)
  return { framework: 'vue', sourceFile: target.sourceFile, props, events, slots, annotations }
}
