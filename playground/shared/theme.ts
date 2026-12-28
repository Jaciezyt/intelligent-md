const STORAGE_KEY = 'imd-theme'

export type Theme = 'light' | 'dark'

export function readTheme(): Theme {
  if (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === 'dark') return 'dark'
  return 'light'
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, theme)
  return theme
}

export function initTheme(): Theme {
  const theme = readTheme()
  document.documentElement.classList.toggle('dark', theme === 'dark')
  return theme
}
