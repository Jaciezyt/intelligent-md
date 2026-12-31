import { createElement as h } from 'react'
import { theme } from 'antd'
import { Area, Column, Line, Pie, type AreaConfig, type ColumnConfig, type LineConfig, type PieConfig } from '@ant-design/charts'

export type AntChartKind = 'bar' | 'line' | 'area' | 'pie'
export type AntChartThemeMode = 'auto' | 'classic' | 'classicDark'

function isDarkHex(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length !== 3 && clean.length !== 6) return false
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean
  const r = Number.parseInt(full.slice(0, 2), 16)
  const g = Number.parseInt(full.slice(2, 4), 16)
  const b = Number.parseInt(full.slice(4, 6), 16)
  if ([r, g, b].some(Number.isNaN)) return false
  return (0.299 * r + 0.587 * g + 0.114 * b) < 128
}

export type AntChartCanvasProps = {
  kind: AntChartKind
  config: Record<string, unknown>
  themeMode: AntChartThemeMode
}

function resolveTheme(themeMode: AntChartThemeMode, bg: string): 'classic' | 'classicDark' {
  if (themeMode !== 'auto') return themeMode
  return isDarkHex(bg) ? 'classicDark' : 'classic'
}

export default function AntChartCanvas({ kind, config, themeMode }: AntChartCanvasProps) {
  const { token } = theme.useToken()
  const merged = { ...config, theme: resolveTheme(themeMode, token.colorBgContainer) }

  if (kind === 'bar') return h(Column, merged as ColumnConfig)
  if (kind === 'line') return h(Line, merged as LineConfig)
  if (kind === 'area') return h(Area, merged as AreaConfig)
  return h(Pie, merged as unknown as PieConfig)
}
