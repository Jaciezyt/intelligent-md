import ts from 'typescript'
import type { Json, Shape } from '@intelligent-md/core'
import type { ComponentAnnotations } from './jsdoc.ts'
import type { ExtractDiagnostic } from './types.ts'

export type RawProp = {
  name: string
  type?: ts.Type
  runtimeShape?: Shape
  optional: boolean
  defaultValue?: Json
  symbol?: ts.Symbol
  unsupportedReason?: string
}

export type RawEvent = {
  targetName: string
  payloadType?: ts.Type
  isVoid?: boolean
  modelProp?: string
}

export type SlotInfo = {
  kind: 'none' | 'inline' | 'blocks' | 'indeterminate'
  source: 'explicit' | 'template' | 'type' | 'html-attrs' | 'ast' | 'indeterminate'
  named: string[]
  reason?: string
}

export type ComponentBlueprint = {
  framework: 'vue-sfc' | 'vue' | 'react'
  sourceFile?: string
  props: Map<string, RawProp>
  events: Map<string, RawEvent>
  slots: SlotInfo
  annotations: ComponentAnnotations
}

export type InspectResult =
  | { ok: true; blueprint: ComponentBlueprint }
  | { ok: false; code: 'CONTRACT_UNAVAILABLE' | 'SFC_UNAVAILABLE'; reason: string; hint?: string; sourceFile?: string }

export type InspectTarget = {
  decl?: ts.Declaration
  symbol?: ts.Symbol
  sourceFile?: string
  component: string
  file: string
  diagnostics: ExtractDiagnostic[]
}

export const ALWAYS_SKIPPED_PROPS = new Set([
  'key',
  'ref',
  'ref_for',
  'ref_key',
  'class',
  'className',
  'style',
  'dangerouslySetInnerHTML'
])

export function isFrameworkInternalFile(fileName: string): boolean {
  return fileName.includes('@vue+runtime')
    || fileName.includes('@vue/runtime')
    || fileName.includes('@vue+shared')
    || fileName.includes('@vue/shared')
    || fileName.includes('@types/react')
    || fileName.includes('lib.dom.d.ts')
}

export function isDeclaredOnlyInFramework(sym: ts.Symbol): boolean {
  const decls = sym.declarations ?? []
  return decls.length > 0 && decls.every(d => isFrameworkInternalFile(d.getSourceFile().fileName))
}

export function unwrapExpr(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur)) {
    cur = cur.expression
  }
  return cur
}

export function isFunctionCallbackType(type: ts.Type): ts.Signature | undefined {
  if (type.isUnion()) {
    for (const m of type.types) {
      if (m.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)) continue
      const sig = m.getCallSignatures()[0]
      if (sig) return sig
    }
    return undefined
  }
  return type.getCallSignatures()[0]
}

export function propNameOf(node: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return node.text
  return undefined
}
