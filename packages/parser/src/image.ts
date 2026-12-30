import type { Diagnostic, DocNode, ImageNode, RangeInSource } from '@intelligent-md/core'

export type ImageInfo = {
  url: string
  alt: string
  title?: string
  width?: number
  height?: number
}

export type ImageResolver = (url: string, info: ImageInfo) => string | boolean | null | undefined
export type ImagePolicy = boolean | ImageResolver

export type ImageContext = {
  source: string
  diagnostics: Diagnostic[]
  images?: ImagePolicy
}

const ALLOWED_IMG_ATTRS = new Set(['src', 'alt', 'title', 'width', 'height'])

export function isSafeUrl(raw: string): boolean {
  // eslint-disable-next-line no-control-regex -- Strip ASCII control chars before URL scheme check.
  const url = raw.replace(/[\u0000-\u0020]/g, '')
  return !/^[\\/]{2}/.test(url) && (!/^[^/?#]*:/.test(url) || /^https?:\/\//i.test(url))
}

export function isSafeLinkUrl(raw: string): boolean {
  if (isSafeUrl(raw)) return true
  // eslint-disable-next-line no-control-regex -- Strip ASCII control chars before URL scheme check.
  const url = raw.replace(/[\u0000-\u0020]/g, '')
  return /^mailto:[^\s<>/?#@]+@[^\s<>/?#@]+\.[^\s<>/?#@]+$/i.test(url)
}

function rejectImage(
  ctx: ImageContext,
  range: RangeInSource,
  code: 'IMAGE_BLOCKED' | 'UNSAFE_LINK',
  message: string
): DocNode {
  ctx.diagnostics.push({ code, range, stage: 'parse', severity: 'warning', recovery: 'text', message })
  return { type: 'text', value: ctx.source.slice(range.start, range.end) }
}

function resolveImageUrl(policy: ImagePolicy | undefined, info: ImageInfo): { ok: true; url: string } | { ok: false } {
  if (policy === false) return { ok: false }
  if (typeof policy !== 'function') return { ok: true, url: info.url }
  try {
    const resolved = policy(info.url, info)
    if (resolved === true) return { ok: true, url: info.url }
    if (typeof resolved === 'string' && resolved.length > 0) return { ok: true, url: resolved }
  } catch { /* Treat resolver errors as blocked image. */ }
  return { ok: false }
}

export function buildImageNode(ctx: ImageContext, info: ImageInfo, range: RangeInSource): DocNode {
  const resolved = resolveImageUrl(ctx.images, info)
  if (!resolved.ok) return rejectImage(ctx, range, 'IMAGE_BLOCKED', 'Image blocked by host image policy')
  if (!isSafeUrl(resolved.url)) return rejectImage(ctx, range, 'UNSAFE_LINK', 'Unsupported image protocol')
  const node: ImageNode = {
    type: 'image',
    url: resolved.url,
    alt: info.alt,
    ...(info.title ? { title: info.title } : {}),
    ...(info.width !== undefined ? { width: info.width } : {}),
    ...(info.height !== undefined ? { height: info.height } : {})
  }
  return node
}

function parseDimension(raw: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/i.exec(raw)
  if (!match) return undefined
  const num = Number(match[1])
  return Number.isFinite(num) && num > 0 ? Math.round(num) : undefined
}

function readHtmlAttrValue(raw: string, offset: number): { value: string; next: number } | undefined {
  const ch = raw[offset]
  if (ch === '"' || ch === "'") {
    const end = raw.indexOf(ch, offset + 1)
    if (end < 0) return undefined
    return { value: raw.slice(offset + 1, end), next: end + 1 }
  }
  if (ch === '{') {
    const end = raw.indexOf('}', offset + 1)
    if (end < 0) return undefined
    return { value: raw.slice(offset + 1, end).trim(), next: end + 1 }
  }
  const bare = /^[^\s"'=<>`]+/.exec(raw.slice(offset))
  return bare ? { value: bare[0], next: offset + bare[0].length } : undefined
}

function parseImgAttributes(raw: string): Record<string, string> | undefined {
  const out: Record<string, string> = Object.create(null)
  let pos = 0
  while (pos < raw.length) {
    pos += /^\s*/.exec(raw.slice(pos))![0].length
    if (pos >= raw.length) break
    const nameMatch = /^([a-zA-Z][\w-]*)\s*=\s*/.exec(raw.slice(pos))
    if (!nameMatch) return undefined
    const name = nameMatch[1].toLowerCase()
    if (!ALLOWED_IMG_ATTRS.has(name) || Object.hasOwn(out, name)) return undefined
    const val = readHtmlAttrValue(raw, pos + nameMatch[0].length)
    if (!val) return undefined
    out[name] = val.value
    pos = val.next
  }
  return out
}

/**
 * Parse a safe static `<img ...>` or `<img ... />` tag into unified ImageInfo.
 * Rejects tags with event handlers (`on*`), `style`, unknown attributes, or missing `src`.
 */
export function parseHtmlImage(raw: string): ImageInfo | undefined {
  const match = /^\s*<img(?:\s+([\s\S]*?))?\s*\/?>\s*$/i.exec(raw)
  if (!match || !match[1]) return undefined
  const attrs = parseImgAttributes(match[1])
  if (!attrs || !attrs.src) return undefined
  const width = attrs.width !== undefined ? parseDimension(attrs.width) : undefined
  const height = attrs.height !== undefined ? parseDimension(attrs.height) : undefined
  if ((attrs.width !== undefined && width === undefined) || (attrs.height !== undefined && height === undefined)) {
    return undefined
  }
  return {
    url: attrs.src,
    alt: attrs.alt ?? '',
    ...(attrs.title ? { title: attrs.title } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {})
  }
}

/**
 * Parse MDC image trailing size attributes such as `{width="480" height="300"}` or `{:width="480"}`.
 */
export function parseMdcImageSuffix(raw: string): { width?: number; height?: number; consumed: number } | undefined {
  const match = /^\{([^{}\r\n]+)\}/.exec(raw)
  if (!match) return undefined
  const body = match[1].trim()
  let width: number | undefined
  let height: number | undefined
  let pos = 0
  while (pos < body.length) {
    pos += /^\s*/.exec(body.slice(pos))![0].length
    if (pos >= body.length) break
    const attr = /^:?(width|height)\s*=\s*/i.exec(body.slice(pos))
    if (!attr) return undefined
    const val = readHtmlAttrValue(body, pos + attr[0].length)
    if (!val) return undefined
    const dim = parseDimension(val.value)
    if (dim === undefined) return undefined
    if (attr[1].toLowerCase() === 'width') width = dim
    else height = dim
    pos = val.next
  }
  if (width === undefined && height === undefined) return undefined
  return { ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}), consumed: match[0].length }
}

export function findTrailingUnclosedImg(source: string, start: number, end: number): number {
  const slice = source.slice(start, end)
  const lastOpen = slice.lastIndexOf('<img')
  if (lastOpen < 0) return -1
  const after = slice.slice(lastOpen + 4)
  if (after.length > 0 && !/^[\s/>]/.test(after)) return -1
  if (after.includes('>') || after.includes('`')) return -1
  let backticks = 0
  for (let i = 0; i < lastOpen; i++) {
    if (slice[i] === '`' && slice[i - 1] !== '\\') backticks++
  }
  if (backticks % 2 === 1) return -1
  return start + lastOpen
}
