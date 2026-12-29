import { isJson, matches, type Json, type Shape } from '@intelligent-md/core'
import type { PropAnnotations } from './jsdoc.ts'
import type { ExtractDiagnostic } from './types.ts'

type Meta = { file: string; component: string; field: string }

function warnInvalid(diagnostics: ExtractDiagnostic[], meta: Meta, message: string) {
  diagnostics.push({ code: 'INVALID_ANNOTATION', level: 'warning', ...meta, message })
}

function applyNumericBounds(shape: Shape, ann: PropAnnotations, meta: Meta, diagnostics: ExtractDiagnostic[]): Shape {
  if (ann.min === undefined && ann.max === undefined) return shape
  if (shape.type !== 'number' && shape.type !== 'integer') {
    warnInvalid(diagnostics, meta, '@imd-min/@imd-max can only be used on numeric props.')
    return shape
  }
  const min = ann.min ?? shape.min
  const max = ann.max ?? shape.max
  if (min !== undefined && max !== undefined && min > max) {
    warnInvalid(diagnostics, meta, `@imd-min (${min}) cannot be greater than @imd-max (${max}).`)
    return shape
  }
  return { ...shape, ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) }
}

function applyLengthBounds(shape: Shape, ann: PropAnnotations, meta: Meta, diagnostics: ExtractDiagnostic[]): Shape {
  if (ann.minLength === undefined && ann.maxLength === undefined) return shape
  if (shape.type !== 'string' && shape.type !== 'array') {
    warnInvalid(diagnostics, meta, '@imd-min-length/@imd-max-length can only be used on string or array props.')
    return shape
  }
  const minLength = ann.minLength ?? shape.minLength
  const maxLength = ann.maxLength ?? shape.maxLength
  if (minLength !== undefined && maxLength !== undefined && minLength > maxLength) {
    warnInvalid(diagnostics, meta, `@imd-min-length (${minLength}) cannot be greater than @imd-max-length (${maxLength}).`)
    return shape
  }
  return {
    ...shape,
    ...(minLength !== undefined ? { minLength } : {}),
    ...(maxLength !== undefined ? { maxLength } : {})
  }
}

export function applyPropAnnotations(
  shape: Shape,
  ann: PropAnnotations,
  meta: Meta,
  diagnostics: ExtractDiagnostic[]
): Shape {
  let out: Shape = { ...shape }
  if (ann.integer) {
    if (out.type === 'number') out = { ...out, type: 'integer' }
    else warnInvalid(diagnostics, meta, '@imd-integer can only be used on numeric props.')
  }
  out = applyNumericBounds(out, ann, meta, diagnostics)
  return applyLengthBounds(out, ann, meta, diagnostics)
}

export function attachDefault(shape: Shape, defaultValue: Json | undefined): Shape {
  if (defaultValue === undefined || !isJson(defaultValue)) return shape
  if (!matches(shape, defaultValue)) return shape
  const copy = { ...shape, default: defaultValue }
  delete copy.required
  return copy
}

export function runtimeTypeNamesToShape(typeNames: readonly string[]): Shape | undefined {
  const unique = [...new Set(typeNames)]
  if (unique.length !== 1) return undefined
  switch (unique[0]) {
    case 'String': return { type: 'string' }
    case 'Number': return { type: 'number' }
    case 'Boolean': return { type: 'boolean' }
    default: return undefined
  }
}

function normalizeDomain(shape: Shape): unknown {
  const copy = { ...shape }
  delete copy.required
  delete copy.default
  if (copy.type === 'array') return { ...copy, items: normalizeDomain(copy.items) }
  if (copy.type === 'object') {
    const fields = Object.fromEntries(
      Object.keys(copy.fields)
        .sort()
        .map(k => [k, { required: Boolean(copy.fields[k].required), shape: normalizeDomain(copy.fields[k]) }])
    )
    return { ...copy, fields }
  }
  if (copy.type === 'enum') return { ...copy, values: [...copy.values].sort() }
  return copy
}

export function sameShapeDomain(a: Shape, b: Shape): boolean {
  return JSON.stringify(normalizeDomain(a)) === JSON.stringify(normalizeDomain(b))
}
