import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Badge, Container, IconButton, LinkButton } from '@astrafoundry/design/ui'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { Layers } from '@astrafoundry/icons/layers'
import { Menu } from '@astrafoundry/icons/menu'
import { Moon } from '@astrafoundry/icons/moon'
import { Sun } from '@astrafoundry/icons/sun'
import { X } from '@astrafoundry/icons/x'
import { demoHref, libraries } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { HeroStage } from './hero-stage.tsx'
import { CapabilitiesSection, LibrariesSection, QuickstartSection, SiteFooter } from './sections.tsx'
import './style.css'

document.title = 'intelligent-md · 流式 Markdown 交互式组件引擎'
document.body.className = 'site-page'

const navItems = [
  { label: '在线预览', href: '#live-demo' },
  { label: 'UI 库示例', href: '#libraries' },
  { label: '核心能力', href: '#capabilities' },
  { label: '快速接入', href: '#quickstart' }
] as const

function Header({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return <header className={
    'sticky top-0 z-50 border-b transition-colors duration-200 ' +
    (scrolled || menuOpen ? 'border-border bg-background/90 backdrop-blur-md' : 'border-transparent bg-background/60')
  }>
    <Container size="wide" className="flex h-16 items-center justify-between gap-4">
      <a href="./" className="flex shrink-0 items-center gap-2.5 text-base font-semibold tracking-tight text-foreground">
        <Layers size={21} />
        <span>intelligent-md</span>
      </a>

      <nav aria-label="主导航" className="hidden items-center gap-6 md:flex">
        {navItems.map(item => (
          <a key={item.href} href={item.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            {item.label}
          </a>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        <IconButton
          label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          variant="ghost"
          size="sm"
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <LinkButton href={demoHref('element')} variant="primary" size="sm" className="hidden sm:inline-flex">
          打开 Playground
          <ArrowRight size={14} />
        </LinkButton>
        <IconButton
          label={menuOpen ? '关闭菜单' : '打开菜单'}
          variant="ghost"
          size="sm"
          className="md:hidden"
          onClick={() => setMenuOpen(open => !open)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </IconButton>
      </div>
    </Container>

    {menuOpen && <div className="border-t border-border bg-background px-5 py-4 md:hidden">
      <nav aria-label="移动端导航" className="flex flex-col gap-3">
        {navItems.map(item => (
          <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="text-sm font-medium text-foreground">
            {item.label}
          </a>
        ))}
        <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-3">
          {libraries.map(lib => (
            <LinkButton key={lib.id} href={demoHref(lib.id)} variant="secondary" size="sm">
              {lib.label}
            </LinkButton>
          ))}
        </div>
      </nav>
    </div>}
  </header>
}

function Hero() {
  return <section className="pt-12 pb-8 sm:pt-20 sm:pb-12">
    <Container size="wide">
      <div className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success" variant="outline">Vue 3 &amp; React 18/19</Badge>
          <Badge variant="soft">MDX / MDC 流式渲染</Badge>
          <Badge variant="soft">零内置 UI 绑定</Badge>
        </div>

        <h1 className="mt-6 font-display text-4xl leading-[1.06] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
          让流式 Markdown 长出可交互的界面
        </h1>

        <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-xl">
          把大模型逐字生成的 Markdown 与声明式组件直接映射到你已有的 UI 库。正文未完即可调节滑块、探索函数图与表单，单个组件异常只做局部容错，绝不中断阅读。
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <LinkButton href={demoHref('element')} variant="primary" size="lg">
            Element Plus Playground
            <ArrowRight size={17} />
          </LinkButton>
          <LinkButton href={demoHref('astra')} variant="secondary" size="lg">
            AstraFoundry (React)
          </LinkButton>
          <LinkButton href={demoHref('reka')} variant="secondary" size="lg">
            Reka UI (Vue)
          </LinkButton>
        </div>
      </div>

      <HeroStage />
    </Container>
  </section>
}

function SiteApp() {
  const [theme, setTheme] = useState<Theme>(() => initTheme())

  function toggleTheme() {
    setTheme(current => applyTheme(current === 'dark' ? 'light' : 'dark'))
  }

  return <div className="min-h-dvh bg-background text-foreground">
    <Header theme={theme} onToggleTheme={toggleTheme} />
    <Hero />
    <LibrariesSection />
    <CapabilitiesSection />
    <QuickstartSection />
    <SiteFooter />
  </div>
}

const root = createRoot(document.querySelector('main')!)
root.render(<StrictMode><SiteApp /></StrictMode>)
window.addEventListener('pagehide', event => {
  if (!event.persisted) root.unmount()
})
