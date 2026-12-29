import ts from 'typescript'
import { isKey, type Shape } from '@intelligent-md/core'
import type { ExtractDiagnostic } from './types.ts'

export {
  applyPropAnnotations,
  attachDefault,
  runtimeTypeNamesToShape,
  sameShapeDomain
} from './shape-annotations.ts'

export type ShapeContext = {
  checker: ts.TypeChecker
  file: string
  component: string
  diagnostics: ExtractDiagnostic[]
  warnPartial: boolean
}

export type ShapeConversion =
  | { ok: true; shape: Shape; hasUndefined: boolean }
  | { ok: false; reason: string }

const MAX_DEPTH = 16

const NON_JSON_TYPE_NAMES = new Set([
  'Function', 'Date', 'RegExp', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Error',
  'AbortSignal', 'Event', 'SyntheticEvent', 'MouseEvent', 'KeyboardEvent', 'ChangeEvent',
  'FocusEvent', 'PointerEvent', 'TouchEvent', 'InputEvent', 'Element', 'HTMLElement',
  'SVGElement', 'Node', 'Window', 'Document', 'File', 'Blob', 'FormData', 'URL',
  'URLSearchParams', 'ArrayBuffer', 'Uint8Array', 'CSSProperties', 'StyleValue',
  'ClassValue', 'VNode', 'VNodeChild', 'ReactElement', 'ReactNode', 'Component',
  'DefineComponent', 'ComponentPublicInstance', 'Ref', 'ComputedRef', 'Slot'
])

function isNonJsonHostObject(type: ts.Type): string | undefined {
  if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
    return 'function or constructor type'
  }
  const sym = type.aliasSymbol ?? type.getSymbol()
  if (!sym) return undefined
  if (NON_JSON_TYPE_NAMES.has(sym.name)) return `non-JSON type "${sym.name}"`
  const decls = sym.declarations ?? []
  if (decls.length > 0 && decls.every(d => d.getSourceFile().fileName.includes('lib.dom.d.ts'))) {
    return `DOM type "${sym.name}"`
  }
  return undefined
}

function isEmptyObjectType(type: ts.Type): boolean {
  return Boolean(type.flags & ts.TypeFlags.Object)
    && type.getProperties().length === 0
    && type.getCallSignatures().length === 0
    && type.getConstructSignatures().length === 0
    && !type.getStringIndexType()
    && !type.getNumberIndexType()
}

function isBrandedPrimitive(type: ts.Type, flag: ts.TypeFlags): boolean {
  if (type.flags & flag) return true
  return type.isIntersection()
    && type.types.some(t => Boolean(t.flags & flag))
    && type.types.every(t => Boolean(t.flags & flag) || isEmptyObjectType(t))
}

function literalValue(type: ts.Type, checker: ts.TypeChecker): string | number | boolean | undefined {
  if (type.isStringLiteral()) return type.value
  if (type.isNumberLiteral()) return Number.isFinite(type.value) ? type.value : undefined
  if (type.flags & ts.TypeFlags.BooleanLiteral) return checker.typeToString(type) === 'true'
  return undefined
}

function withNullable(shape: Shape, nullable: boolean): Shape {
  return nullable ? { ...shape, nullable: true } : shape
}

function collectEnumValues(rest: readonly ts.Type[], checker: ts.TypeChecker): (string | number | boolean)[] | string {
  const values: (string | number | boolean)[] = []
  const seen = new Set<string | number | boolean>()
  for (const member of rest) {
    const val = literalValue(member, checker)
    if (val === undefined) return `unsupported union "${checker.typeToString(member)}"`
    if (!seen.has(val)) {
      seen.add(val)
      values.push(val)
    }
  }
  return values
}

function splitUnionMembers(types: readonly ts.Type[]) {
  let hasUndefined = false
  let hasNull = false
  const rest: ts.Type[] = []
  for (const member of types) {
    if (member.flags & ts.TypeFlags.Undefined) hasUndefined = true
    else if (member.flags & ts.TypeFlags.Null) hasNull = true
    else if (!(member.flags & ts.TypeFlags.Never)) rest.push(member)
  }
  return { hasUndefined, hasNull, rest }
}

function convertUnion(
  types: readonly ts.Type[],
  ctx: ShapeContext,
  fieldPath: string,
  depth: number,
  visiting: Set<ts.Type>
): ShapeConversion {
  const { hasUndefined, hasNull, rest } = splitUnionMembers(types)
  if (rest.length === 0) return { ok: false, reason: 'only null/undefined' }
  if (rest.length === 1) {
    const inner = convertType(rest[0], ctx, fieldPath, depth, visiting)
    if (!inner.ok) return inner
    return { ok: true, shape: withNullable(inner.shape, hasNull), hasUndefined: hasUndefined || inner.hasUndefined }
  }
  if (rest.every(m => Boolean(m.flags & ts.TypeFlags.BooleanLiteral))) {
    return { ok: true, shape: withNullable({ type: 'boolean' }, hasNull), hasUndefined }
  }
  if (rest.some(m => isBrandedPrimitive(m, ts.TypeFlags.String)) && rest.every(m => isBrandedPrimitive(m, ts.TypeFlags.String) || m.isStringLiteral())) {
    return { ok: true, shape: withNullable({ type: 'string' }, hasNull), hasUndefined }
  }
  if (rest.some(m => isBrandedPrimitive(m, ts.TypeFlags.Number)) && rest.every(m => isBrandedPrimitive(m, ts.TypeFlags.Number) || m.isNumberLiteral())) {
    return { ok: true, shape: withNullable({ type: 'number' }, hasNull), hasUndefined }
  }
  const values = collectEnumValues(rest, ctx.checker)
  if (typeof values === 'string') return { ok: false, reason: values }
  return { ok: true, shape: withNullable({ type: 'enum', values }, hasNull), hasUndefined }
}

function convertTuple(
  type: ts.TypeReference,
  ctx: ShapeContext,
  fieldPath: string,
  depth: number,
  visiting: Set<ts.Type>
): ShapeConversion {
  const target = type.target as ts.TupleType
  const flags = target.elementFlags ?? []
  if (flags.some(f => Boolean(f & (ts.ElementFlags.Rest | ts.ElementFlags.Variadic)))) {
    return { ok: false, reason: 'variadic tuple type' }
  }
  const args = ctx.checker.getTypeArguments(type)
  if (args.length === 0) return { ok: false, reason: 'empty tuple type' }
  const first = convertType(args[0], ctx, `${fieldPath}[0]`, depth + 1, visiting)
  if (!first.ok) return first
  const firstJson = JSON.stringify(first.shape)
  for (let i = 1; i < args.length; i++) {
    const next = convertType(args[i], ctx, `${fieldPath}[${i}]`, depth + 1, visiting)
    if (!next.ok || JSON.stringify(next.shape) !== firstJson) {
      return { ok: false, reason: 'heterogeneous tuple type' }
    }
  }
  const minLength = flags.length ? flags.filter(f => Boolean(f & ts.ElementFlags.Required)).length : args.length
  return { ok: true, shape: { type: 'array', items: first.shape, minLength, maxLength: args.length }, hasUndefined: false }
}

function convertObjectProperty(
  prop: ts.Symbol,
  ctx: ShapeContext,
  fieldPath: string,
  depth: number,
  visiting: Set<ts.Type>
): { status: 'ok'; shape: Shape } | { status: 'skip' } | { status: 'fail'; reason: string } {
  const optionalFlag = Boolean(prop.flags & ts.SymbolFlags.Optional)
  if (!isKey(prop.name)) {
    return optionalFlag ? { status: 'skip' } : { status: 'fail', reason: `required field "${prop.name}" is not a valid contract key` }
  }
  const converted = convertType(ctx.checker.getTypeOfSymbol(prop), ctx, `${fieldPath}.${prop.name}`, depth + 1, visiting)
  const isRequired = !optionalFlag && (!converted.ok || !converted.hasUndefined)
  if (!converted.ok) {
    return isRequired ? { status: 'fail', reason: `required field "${prop.name}" has ${converted.reason}` } : { status: 'skip' }
  }
  return { status: 'ok', shape: isRequired ? { ...converted.shape, required: true } : converted.shape }
}

function convertObject(
  type: ts.Type,
  ctx: ShapeContext,
  fieldPath: string,
  depth: number,
  visiting: Set<ts.Type>
): ShapeConversion {
  const hostReason = isNonJsonHostObject(type)
  if (hostReason) return { ok: false, reason: hostReason }
  if (type.getStringIndexType() || type.getNumberIndexType()) {
    return { ok: false, reason: 'open-ended index signature (Record / dictionary)' }
  }
  if (visiting.has(type)) return { ok: false, reason: 'cyclic object type' }
  visiting.add(type)
  const fields: Record<string, Shape> = {}
  const props = type.getProperties()
  let skipped = 0
  for (const prop of props) {
    const res = convertObjectProperty(prop, ctx, fieldPath, depth, visiting)
    if (res.status === 'fail') {
      visiting.delete(type)
      return { ok: false, reason: res.reason }
    }
    if (res.status === 'skip') skipped++
    else fields[prop.name] = res.shape
  }
  visiting.delete(type)
  if (props.length > 0 && Object.keys(fields).length === 0 && skipped > 0) {
    return { ok: false, reason: 'object has no JSON-serializable fields' }
  }
  return { ok: true, shape: { type: 'object', fields }, hasUndefined: false }
}

function convertPrimitiveOrLiteral(type: ts.Type, checker: ts.TypeChecker): ShapeConversion | undefined {
  const unsupportedFlags = ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never
    | ts.TypeFlags.Void | ts.TypeFlags.Undefined | ts.TypeFlags.Null
    | ts.TypeFlags.BigInt | ts.TypeFlags.BigIntLiteral | ts.TypeFlags.ESSymbol | ts.TypeFlags.UniqueESSymbol
  if (type.flags & unsupportedFlags) {
    return { ok: false, reason: `unsupported type "${checker.typeToString(type)}"` }
  }
  if (isBrandedPrimitive(type, ts.TypeFlags.String)) return { ok: true, shape: { type: 'string' }, hasUndefined: false }
  if (isBrandedPrimitive(type, ts.TypeFlags.Number)) return { ok: true, shape: { type: 'number' }, hasUndefined: false }
  if (type.flags & ts.TypeFlags.Boolean) return { ok: true, shape: { type: 'boolean' }, hasUndefined: false }
  const lit = literalValue(type, checker)
  if (lit !== undefined) return { ok: true, shape: { type: 'enum', values: [lit] }, hasUndefined: false }
  return undefined
}

function convertArray(
  type: ts.Type,
  ctx: ShapeContext,
  fieldPath: string,
  depth: number,
  visiting: Set<ts.Type>
): ShapeConversion {
  const elem = ctx.checker.getTypeArguments(type as ts.TypeReference)[0]
  if (!elem) return { ok: false, reason: 'untyped array element' }
  if (visiting.has(type)) return { ok: false, reason: 'cyclic array type' }
  visiting.add(type)
  const items = convertType(elem, ctx, `${fieldPath}[]`, depth + 1, visiting)
  visiting.delete(type)
  if (!items.ok) return { ok: false, reason: `array element has ${items.reason}` }
  return { ok: true, shape: { type: 'array', items: items.shape }, hasUndefined: false }
}

export function convertType(
  rawType: ts.Type,
  ctx: ShapeContext,
  fieldPath: string,
  depth = 0,
  visiting: Set<ts.Type> = new Set()
): ShapeConversion {
  if (depth > MAX_DEPTH) return { ok: false, reason: 'type exceeds maximum nesting depth' }
  const type = rawType.flags & ts.TypeFlags.TypeParameter
    ? (ctx.checker.getBaseConstraintOfType(rawType) ?? rawType)
    : rawType
  if (type.isUnion()) return convertUnion(type.types, ctx, fieldPath, depth, visiting)
  const prim = convertPrimitiveOrLiteral(type, ctx.checker)
  if (prim) return prim
  if (ctx.checker.isTupleType(type)) return convertTuple(type as ts.TypeReference, ctx, fieldPath, depth, visiting)
  if (ctx.checker.isArrayType(type)) return convertArray(type, ctx, fieldPath, depth, visiting)
  if ((type.flags & ts.TypeFlags.Object) || type.isIntersection()) {
    return convertObject(type, ctx, fieldPath, depth, visiting)
  }
  return { ok: false, reason: `unsupported type "${ctx.checker.typeToString(type)}"` }
}
