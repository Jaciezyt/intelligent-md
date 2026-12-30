import { matches, type ComponentContract, type Json } from '@intelligent-md/core'

export type BindingFallback = 'snap' | 'keep' | 'strict'

export type NumericConstraintSpec = {
  lo: number
  hi: number
  propMin?: number
  propMax?: number
  step?: number
  origin?: number
}

export type AlignedNumericDomain = {
  min?: number
  max?: number
  step?: number
  scale: number
  originScaled: bigint
  stepScaled: bigint
  minTick?: bigint
  maxTick?: bigint
}

const MAX_DECIMAL_PLACES = 6
const TOLERANCE = 1e-9

function isNumericShape(field: ComponentContract['props'][string] | undefined): boolean {
  return field?.type === 'number' || field?.type === 'integer'
}

function numericPropValue(
  contract: ComponentContract,
  props: Record<string, Json>,
  name: string
): number | undefined {
  if (!isNumericShape(contract.props[name])) return undefined
  const value = props[name]
  return typeof value === 'number' ? value : undefined
}

function resolveGridStep(isInteger: boolean, propStep: number | undefined, propMin: number | undefined) {
  if (propStep !== undefined) return { step: propStep, origin: propMin ?? 0 }
  if (isInteger) return { step: 1, origin: 0 }
  return { step: undefined, origin: undefined }
}

export function extractNumericSpec(
  contract: ComponentContract,
  props: Record<string, Json>
): NumericConstraintSpec | null {
  const modelProp = contract.model?.prop
  if (!modelProp) return null
  const modelShape = contract.props[modelProp]
  if (!modelShape || (modelShape.type !== 'number' && modelShape.type !== 'integer')) return null

  const propMin = numericPropValue(contract, props, 'min')
  const propMax = numericPropValue(contract, props, 'max')
  const propStep = numericPropValue(contract, props, 'step')
  if (propMin !== undefined && propMax !== undefined && propMin >= propMax) return null
  if (propStep !== undefined && propStep <= 0) return null

  const lo = Math.max(modelShape.min ?? -Infinity, propMin ?? -Infinity)
  const hi = Math.min(modelShape.max ?? Infinity, propMax ?? Infinity)
  if (lo > hi) return null

  const grid = resolveGridStep(modelShape.type === 'integer', propStep, propMin)
  return { lo, hi, propMin, propMax, step: grid.step, origin: grid.origin }
}

export function withinOwnNumericBounds(
  contract: ComponentContract,
  props: Record<string, Json>,
  value: number
): boolean {
  const spec = extractNumericSpec(contract, props)
  if (!spec) return false
  return value >= spec.lo - TOLERANCE && value <= spec.hi + TOLERANCE
}

function decimalPlaces(value: number): number | null {
  if (!Number.isFinite(value)) return null
  const raw = String(value).toLowerCase()
  const expIdx = raw.indexOf('e')
  let places: number
  if (expIdx >= 0) {
    const mantissa = raw.slice(0, expIdx)
    const exp = Number(raw.slice(expIdx + 1))
    const dot = mantissa.indexOf('.')
    const frac = dot >= 0 ? mantissa.length - dot - 1 : 0
    places = Math.max(0, frac - exp)
  } else {
    const dot = raw.indexOf('.')
    places = dot >= 0 ? raw.length - dot - 1 : 0
  }
  return places <= MAX_DECIMAL_PLACES ? places : null
}

function scaledInt(value: number, factor: number): bigint | null {
  const scaled = Math.round(value * factor)
  if (!Number.isSafeInteger(scaled)) return null
  if (Math.abs(scaled / factor - value) > TOLERANCE) return null
  return BigInt(scaled)
}

function egcd(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  let oldR = a
  let r = b
  let oldS = 1n
  let s = 0n
  let oldT = 0n
  let t = 1n
  while (r !== 0n) {
    const q = oldR / r
    ;[oldR, r] = [r, oldR - q * r]
    ;[oldS, s] = [s, oldS - q * s]
    ;[oldT, t] = [t, oldT - q * t]
  }
  return { g: oldR, x: oldS, y: oldT }
}

function positiveMod(value: bigint, mod: bigint): bigint {
  const rem = value % mod
  return rem < 0n ? rem + mod : rem
}

function mergeCongruence(
  a: bigint,
  s: bigint,
  b: bigint,
  t: bigint
): { origin: bigint; step: bigint } | null {
  const { g, x } = egcd(s, t)
  const diff = b - a
  if (diff % g !== 0n) return null
  const tDivG = t / g
  const step = (s / g) * t
  const factor = positiveMod((diff / g) * x, tDivG)
  const origin = positiveMod(a + s * factor, step)
  return { origin, step }
}

function resolveScale(specs: readonly NumericConstraintSpec[]): number | null {
  let maxPlaces = 0
  for (const spec of specs) {
    if (spec.step === undefined) continue
    const pStep = decimalPlaces(spec.step)
    const pOrigin = decimalPlaces(spec.origin ?? 0)
    if (pStep === null || pOrigin === null) return null
    maxPlaces = Math.max(maxPlaces, pStep, pOrigin)
  }
  return 10 ** maxPlaces
}

function roundToScale(scaled: bigint, factor: number): number | null {
  const num = Number(scaled)
  if (!Number.isSafeInteger(num)) return null
  return Number((num / factor).toFixed(MAX_DECIMAL_PLACES))
}

function computeTickBounds(
  lo: number,
  hi: number,
  origin: bigint,
  step: bigint,
  factor: number
): { minTick?: bigint; maxTick?: bigint; min?: number; max?: number } | null {
  const originNum = Number(origin)
  const stepNum = Number(step)
  if (!Number.isSafeInteger(originNum) || !Number.isSafeInteger(stepNum)) return null

  let minTick: bigint | undefined
  let maxTick: bigint | undefined
  if (Number.isFinite(lo)) {
    const raw = Math.ceil((lo * factor - originNum) / stepNum - TOLERANCE)
    if (!Number.isSafeInteger(raw)) return null
    minTick = BigInt(raw)
  }
  if (Number.isFinite(hi)) {
    const raw = Math.floor((hi * factor - originNum) / stepNum + TOLERANCE)
    if (!Number.isSafeInteger(raw)) return null
    maxTick = BigInt(raw)
  }
  if (minTick !== undefined && maxTick !== undefined && minTick > maxTick) return null

  const min = minTick !== undefined ? roundToScale(origin + minTick * step, factor) : undefined
  const max = maxTick !== undefined ? roundToScale(origin + maxTick * step, factor) : undefined
  if (min === null || max === null) return null
  return { minTick, maxTick, min, max }
}

function intersectStepGrids(
  specs: readonly NumericConstraintSpec[],
  factor: number
): { origin: bigint; step: bigint } | null {
  let origin = 0n
  let step = 0n
  for (const spec of specs) {
    if (spec.step === undefined) continue
    const nextStep = scaledInt(spec.step, factor)
    const nextOrigin = scaledInt(spec.origin ?? 0, factor)
    if (nextStep === null || nextOrigin === null || nextStep <= 0n) return null
    if (step === 0n) {
      step = nextStep
      origin = positiveMod(nextOrigin, nextStep)
    } else {
      const merged = mergeCongruence(origin, step, positiveMod(nextOrigin, nextStep), nextStep)
      if (!merged) return null
      origin = merged.origin
      step = merged.step
    }
  }
  return step > 0n ? { origin, step } : null
}

export function intersectNumericSpecs(specs: readonly NumericConstraintSpec[]): AlignedNumericDomain | null {
  if (!specs.length) return null
  let lo = -Infinity
  let hi = Infinity
  let hasStep = false
  for (const spec of specs) {
    if (spec.lo > lo) lo = spec.lo
    if (spec.hi < hi) hi = spec.hi
    if (spec.step !== undefined) hasStep = true
  }
  if (lo > hi) return null
  if (!hasStep) {
    return {
      ...(Number.isFinite(lo) ? { min: lo } : {}),
      ...(Number.isFinite(hi) ? { max: hi } : {}),
      scale: 1,
      originScaled: 0n,
      stepScaled: 0n
    }
  }

  const factor = resolveScale(specs)
  if (factor === null) return null
  const grid = intersectStepGrids(specs, factor)
  if (!grid) return null
  const stepValue = roundToScale(grid.step, factor)
  if (stepValue === null || stepValue <= 0) return null
  const bounds = computeTickBounds(lo, hi, grid.origin, grid.step, factor)
  if (!bounds) return null

  return {
    ...(bounds.min !== undefined ? { min: bounds.min } : {}),
    ...(bounds.max !== undefined ? { max: bounds.max } : {}),
    step: stepValue,
    scale: factor,
    originScaled: grid.origin,
    stepScaled: grid.step,
    minTick: bounds.minTick,
    maxTick: bounds.maxTick
  }
}

export function snapToNumericDomain(domain: AlignedNumericDomain, value: number): number | null {
  if (!Number.isFinite(value)) return null
  let clamped = value
  if (domain.min !== undefined && clamped < domain.min) clamped = domain.min
  if (domain.max !== undefined && clamped > domain.max) clamped = domain.max
  if (domain.stepScaled === 0n) return clamped

  const originNum = Number(domain.originScaled)
  const stepNum = Number(domain.stepScaled)
  if (!Number.isSafeInteger(originNum) || !Number.isSafeInteger(stepNum)) return null

  const rounded = Math.round((clamped * domain.scale - originNum) / stepNum)
  if (!Number.isSafeInteger(rounded)) return null
  let tick = BigInt(rounded)
  if (domain.minTick !== undefined && tick < domain.minTick) tick = domain.minTick
  if (domain.maxTick !== undefined && tick > domain.maxTick) tick = domain.maxTick
  return roundToScale(domain.originScaled + tick * domain.stepScaled, domain.scale)
}

export function equalAlignedDomain(
  a: AlignedNumericDomain | null | undefined,
  b: AlignedNumericDomain | null | undefined
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.min === b.min
    && a.max === b.max
    && a.step === b.step
    && a.scale === b.scale
    && a.originScaled === b.originScaled
    && a.stepScaled === b.stepScaled
    && a.minTick === b.minTick
    && a.maxTick === b.maxTick
}

export function applyAlignedProps(
  contract: ComponentContract,
  props: Record<string, Json>,
  domain: AlignedNumericDomain
): void {
  const canProjectRange = domain.min === undefined || domain.max === undefined || domain.min < domain.max
  if (canProjectRange) {
    if (domain.min !== undefined && isNumericShape(contract.props.min) && matches(contract.props.min, domain.min)) {
      props.min = domain.min
    }
    if (domain.max !== undefined && isNumericShape(contract.props.max) && matches(contract.props.max, domain.max)) {
      props.max = domain.max
    }
  }
  if (domain.step !== undefined && isNumericShape(contract.props.step) && matches(contract.props.step, domain.step)) {
    props.step = domain.step
  }
}
