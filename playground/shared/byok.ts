import type { Locale } from './i18n.ts'

export type ByokConfig = {
  baseUrl: string
  model: string
  apiKey: string
  persist?: boolean
}

export const byokPresets = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { label: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' }
] as const

export function getByokPresets(locale: Locale = 'zh') {
  return byokPresets.map(preset => (
    preset.label === '本地 Ollama' && locale === 'en'
      ? { ...preset, label: 'Local Ollama' }
      : preset
  ))
}

const STORAGE_KEY = 'imd-byok-session'
const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])
let memoryConfig: ByokConfig | null = null

export function isLoopbackUrl(raw: string) {
  try {
    return loopback.has(new URL(raw.trim()).hostname)
  } catch {
    return false
  }
}

export function resolveEndpoint(baseUrl: string): string | undefined {
  try {
    const url = new URL(baseUrl.trim() || 'https://api.openai.com/v1')
    const local = loopback.has(url.hostname)
    if (url.username || url.password || url.search || url.hash) return
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return
    const path = url.pathname.replace(/\/+$/, '')
    url.pathname = path.endsWith('/chat/completions') ? path : path + '/chat/completions'
    return url.href
  } catch {
    return
  }
}

export function validateByok(config: ByokConfig, locale: Locale = 'zh'): string | undefined {
  const endpoint = resolveEndpoint(config.baseUrl)
  if (!endpoint) {
    return locale === 'en'
      ? 'Please enter a valid HTTPS Base URL (HTTP is allowed for localhost).'
      : '请输入合法的 HTTPS 接口地址（本机地址允许 HTTP）。'
  }
  if (!config.model.trim()) return locale === 'en' ? 'Please enter a model name.' : '请输入模型名称。'
  if (!config.apiKey.trim() && !isLoopbackUrl(endpoint)) {
    return locale === 'en' ? 'An API Key is required for remote endpoints.' : '远端接口需要填写 API Key。'
  }
  return
}

export function loadByok(): ByokConfig | null {
  if (memoryConfig) return memoryConfig
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ByokConfig>
    if (typeof parsed.baseUrl === 'string' && typeof parsed.model === 'string' && typeof parsed.apiKey === 'string') {
      memoryConfig = { baseUrl: parsed.baseUrl, model: parsed.model, apiKey: parsed.apiKey, persist: true }
      return memoryConfig
    }
  } catch { /* Ignore corrupt storage. */ }
  return null
}

export function saveByok(config: ByokConfig): ByokConfig {
  const clean: ByokConfig = {
    baseUrl: config.baseUrl.trim() || 'https://api.openai.com/v1',
    model: config.model.trim(),
    apiKey: config.apiKey.trim(),
    persist: Boolean(config.persist)
  }
  memoryConfig = clean
  if (typeof sessionStorage !== 'undefined') {
    if (clean.persist) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(clean))
    else sessionStorage.removeItem(STORAGE_KEY)
  }
  return clean
}

export function clearByok() {
  memoryConfig = null
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(STORAGE_KEY)
}
