import { useEffect, useState } from 'react'
import { Container, IconButton, LinkButton } from '@astrafoundry/design/ui'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { BookOpen } from '@astrafoundry/icons/book-open'
import { Moon } from '@astrafoundry/icons/moon'
import { Sun } from '@astrafoundry/icons/sun'
import { BrandLogo, GitHubLink } from '../shared/logo.tsx'
import { demoHref, docsHref } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { HeroStage } from './hero-stage.tsx'
import { CapabilitiesSection, LibrariesSection, QuickstartSection, SiteFooter } from './sections.tsx'
import './style.css'

const navItems = [
  { label: 'Docs', href: docsHref() },
  { label: 'Playground', href: demoHref('astra') }
] as const

function Header({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return <header className={
    'sticky top-0 z-50 border-b transition-colors duration-200 ' +
    (scrolled ? 'border-border bg-background/90 backdrop-blur-md' : 'border-transparent bg-background/60')
  }>
    <Container size="wide" className="flex h-16 items-center justify-between gap-2 sm:gap-4">
      <a href="./" className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight text-foreground sm:gap-2.5">
        <BrandLogo size={22} />
        <span>intelligent-md</span>
      </a>

      <div className="flex items-center gap-3 sm:gap-5">
        <nav aria-label="主导航" className="flex items-center gap-3 sm:gap-6">
          {navItems.map(item => (
            <a key={item.href} href={item.href} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <GitHubLink />
          <IconButton
            label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
            variant="ghost"
            size="sm"
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
        </div>
      </div>
    </Container>
  </header>
}

function Hero() {
  return <section className="pt-12 pb-8 sm:pt-20 sm:pb-12">
    <Container size="wide">
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
          让流式 Markdown 长出可交互的界面
        </h1>

        <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-xl">
          面向 Vue 3 与 React 的流式 MDX / MDC 渲染引擎，直接接入你现有的 UI 组件库，用于 AI 对话界面与可移植的交互文档。
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <LinkButton href={demoHref('astra')} variant="primary" size="lg">
            Playground
            <ArrowRight size={17} />
          </LinkButton>
          <LinkButton href={docsHref()} variant="secondary" size="lg">
            <BookOpen size={17} />
            阅读文档
          </LinkButton>
        </div>
      </div>

      <HeroStage />
    </Container>
  </section>
}

function SiteApp() {
  const [theme, setTheme] = useState<Theme>(() => initTheme())

  useEffect(() => {
    const id = location.hash.replace(/^#/, '')
    if (!id) return
    document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [])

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

export const title = 'intelligent-md · 流式 Markdown 交互式组件引擎'
export const bodyClass = 'site-page'
export const Component = SiteApp
