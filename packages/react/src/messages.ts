export type RendererMessages = {
  controlUnavailable?: string | ((name: string) => string)
  retry?: string
  componentUnavailable?: string | ((name: string) => string)
  loading?: string | ((name: string) => string)
}

export function formatMessage(
  entry: string | ((name: string) => string) | undefined,
  name: string,
  fallback: string
): string {
  if (typeof entry === 'function') {
    try {
      const value = entry(name)
      if (typeof value === 'string' && value) return value
    } catch { /* Fall back to default message. */ }
  } else if (typeof entry === 'string' && entry) {
    return entry
  }
  return fallback
}
