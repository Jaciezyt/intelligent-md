export type ParseLimits = Partial<{
  maxInputLength: number
  maxDepth: number
  maxAttributeLength: number
  maxPendingLength: number
}>

export function parseLimits(limits: ParseLimits = {}): Required<ParseLimits> {
  const result = { maxInputLength: 1_048_576, maxDepth: 100,
    maxAttributeLength: 65_536, maxPendingLength: 65_536, ...limits }
  for (const [field, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value) || value < 1 || (field === 'maxDepth' && value > 100)) {
      throw new RangeError('Invalid limits.' + field)
    }
  }
  return result
}
