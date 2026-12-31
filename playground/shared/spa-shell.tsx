import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { readQueryLocale, saveLocale, syncLocaleFromLocation, type Locale } from './i18n.ts'
import './astra-theme.css'

export type SpaRoute = 'site' | 'docs' | 'astra'
type Route = SpaRoute | 'element' | 'antd' | 'nuxt-ui' | 'charts'
type PageModule = {
  Component: ComponentType
  bodyClass: string
  title?: string
  getTitle?: (locale: Locale) => string
}

export function resolveRoute(search: string): Route {
  const query = new URLSearchParams(search)
  if (query.has('element')) return 'element'
  if (query.has('antd')) return 'antd'
  if (query.has('nuxt-ui')) return 'nuxt-ui'
  if (query.has('charts')) return 'charts'
  if (query.has('docs')) return 'docs'
  if (query.has('astra') || query.has('chat')) return 'astra'
  return 'site'
}

function isSpaRoute(route: Route): route is SpaRoute {
  return route === 'site' || route === 'docs' || route === 'astra'
}

const moduleCache = new Map<SpaRoute, Promise<PageModule>>()

function loadSpaModule(route: SpaRoute): Promise<PageModule> {
  let pending = moduleCache.get(route)
  if (!pending) {
    if (route === 'docs') pending = import('../docs/main.tsx')
    else if (route === 'astra') pending = import('../astra/main.tsx')
    else pending = import('../site/main.tsx')
    moduleCache.set(route, pending)
  }
  return pending
}

function resolveAnchor(target: EventTarget | null): { anchor: HTMLAnchorElement; url: URL; route: Route } | null {
  const anchor = target instanceof Element ? target.closest('a[href]') as HTMLAnchorElement | null : null
  if (!anchor || anchor.target || anchor.hasAttribute('download')) return null
  let url: URL
  try {
    url = new URL(anchor.href)
  } catch {
    return null
  }
  if (url.origin !== location.origin || url.pathname !== location.pathname) return null
  return { anchor, url, route: resolveRoute(url.search) }
}

let activeDispose: (() => void) | null = null

export function startSpa(initialRoute: SpaRoute) {
  activeDispose?.()
  const container = document.querySelector<HTMLElement>('main')!
  const root = createRoot(container)
  const controller = new AbortController()
  const { signal } = controller
  let activeRoute: SpaRoute | null = null
  let serial = 0
  let mountSeq = 0

  async function render(route: SpaRoute) {
    const token = ++serial
    const locale = syncLocaleFromLocation()
    const mod = await loadSpaModule(route)
    if (token !== serial || signal.aborted) return
    activeRoute = route
    document.body.className = mod.bodyClass
    const nextTitle = mod.getTitle ? mod.getTitle(locale) : mod.title
    if (nextTitle) document.title = nextTitle
    const Page = mod.Component
    root.render(<StrictMode><Page key={++mountSeq} /></StrictMode>)
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function prefetch(target: EventTarget | null) {
    const info = resolveAnchor(target)
    if (info && isSpaRoute(info.route) && info.route !== activeRoute) {
      void loadSpaModule(info.route)
    }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    const info = resolveAnchor(event.target)
    if (!info || !isSpaRoute(info.route)) return
    const nextLang = readQueryLocale(info.url.search)
    const isLocaleLink = info.anchor.hasAttribute('hreflang')
    if (info.route === activeRoute && info.url.search === location.search && info.url.hash === location.hash) {
      if (isLocaleLink) event.preventDefault()
      return
    }
    event.preventDefault()
    if (isLocaleLink && nextLang) saveLocale(nextLang)
    history.pushState(null, '', info.url.pathname + info.url.search + info.url.hash)
    syncLocaleFromLocation(isLocaleLink)
    void render(info.route)
  }, { signal })

  document.addEventListener('pointerover', event => prefetch(event.target), { passive: true, signal })
  document.addEventListener('focusin', event => prefetch(event.target), { passive: true, signal })

  window.addEventListener('popstate', () => {
    const nextRoute = resolveRoute(location.search)
    if (!isSpaRoute(nextRoute)) {
      location.reload()
      return
    }
    syncLocaleFromLocation()
    if (nextRoute === activeRoute && activeRoute === 'docs') return
    if (nextRoute !== activeRoute || activeRoute === 'astra') void render(nextRoute)
  }, { signal })

  const dispose = () => {
    controller.abort()
    root.unmount()
    if (activeDispose === dispose) activeDispose = null
  }
  activeDispose = dispose

  window.addEventListener('pagehide', event => {
    if (!event.persisted) dispose()
  }, { signal })

  import.meta.hot?.dispose(dispose)
  void render(initialRoute)
}
