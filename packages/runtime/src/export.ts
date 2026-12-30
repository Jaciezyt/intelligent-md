import type { ComponentContract, DialectsConfig, Json } from '@intelligent-md/core'
import { convert, serialize, type ConvertResult, type ImagePolicy, type ParseLimits, type SerializeOptions } from '@intelligent-md/parser'
import type { Snapshot } from './session.ts'

export type SessionExportOptions = Omit<SerializeOptions, 'format' | 'catalog' | 'state'> & {
  format?: 'mdx' | 'mdc'
  includeInitialState?: boolean
}

export type ExportDocumentOptions = Omit<SerializeOptions, 'format' | 'catalog'> & {
  source: string
  from: 'mdx' | 'mdc'
  to?: 'mdx' | 'mdc'
  recoverDisplayProps?: boolean
  images?: ImagePolicy
  dialects?: DialectsConfig
  limits?: ParseLimits
}

export function exportSnapshot(
  snapshot: Snapshot,
  contracts: readonly ComponentContract[],
  defaultFormat: 'mdx' | 'mdc',
  options: SessionExportOptions = {}
): string {
  const { format = defaultFormat, includeInitialState, wrapper, ...rest } = options
  const mode = rest.mode ?? 'interactive'
  let resolvedWrapper = wrapper
  if (resolvedWrapper && includeInitialState && mode === 'interactive' && Object.keys(snapshot.state).length > 0) {
    const base = typeof resolvedWrapper === 'string' ? { name: resolvedWrapper } : resolvedWrapper
    resolvedWrapper = { name: base.name, props: { ...base.props, initialState: snapshot.state as Record<string, Json> } }
  }
  return serialize(snapshot.tree, {
    ...rest,
    format,
    mode,
    wrapper: resolvedWrapper,
    catalog: contracts,
    state: snapshot.state
  })
}

export function exportDocumentWithContracts(
  contracts: readonly ComponentContract[],
  options: ExportDocumentOptions,
  defaultImages?: ImagePolicy,
  defaultDialects?: DialectsConfig
): ConvertResult {
  const { to = options.from, images = defaultImages, dialects = defaultDialects, ...rest } = options
  return convert({ ...rest, to, images, dialects, catalog: contracts })
}
