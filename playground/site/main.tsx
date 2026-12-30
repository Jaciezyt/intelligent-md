import { useEffect, useState } from 'react'
import { Container, IconButton, LinkButton, LocaleSwitch } from '@astrafoundry/design/ui'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { BookOpen } from '@astrafoundry/icons/book-open'
import { Moon } from '@astrafoundry/icons/moon'
import { Sun } from '@astrafoundry/icons/sun'
import { buildLocaleLinks, useLocale, type Locale } from '../shared/i18n.ts'
import { BrandLogo, GitHubLink } from '../shared/logo.tsx'
import { demoHref, docsHref, homeHref } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { getSiteContent } from './content.ts'
import { HeroStage } from './hero-stage.tsx'
import { CapabilitiesSection, LibrariesSection, QuickstartSection, SiteFooter } from './sections.tsx'
import './style.css'

function Header({ locale, theme, onToggleTheme }: { locale: Locale; theme: Theme; onToggleTheme: () => void }) {
  const [scrolled, setScrolled] = useState(false)
  const copy = getSiteContent(locale).header
  const navItems = [
    { label: copy.docs, href: docsHref() },
    { label: copy.playground, href: demoHref('astra') }
  ] as const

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
    <Container size="wide" className="flex h-16 items-center justify-between gap-1.5 sm:gap-4">
      <a href={homeHref()} className="flex shrink-0 items-center gap-1.5 text-sm font-semibold tracking-tight text-foreground sm:gap-2.5 sm:text-base">
        <BrandLogo size={20} className="sm:size-[22px]" />
        <span>intelligent-md</span>
      </a>

      <div className="flex items-center gap-2 sm:gap-5">
        <nav aria-label={copy.navAria} className="flex items-center gap-2.5 sm:gap-6">
          {navItems.map(item => (
            <a key={item.href} href={item.href} className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:text-sm">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-0.5 sm:gap-1">
          <LocaleSwitch
            label={copy.localeLabel}
            links={buildLocaleLinks(locale)}
            className="size-7 sm:size-8"
          />
          <GitHubLink className="size-7 sm:size-8" />
          <IconButton
            label={theme === 'dark' ? copy.toLight : copy.toDark}
            variant="ghost"
            size="sm"
            className="size-7 sm:size-8"
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </IconButton>
        </div>
      </div>
    </Container>
  </header>
}

function Hero({ locale }: { locale: Locale }) {
  const copy = getSiteContent(locale).hero
  return <section className="pt-12 pb-8 sm:pt-20 sm:pb-12">
    <Container size="wide">
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl leading-[1.06] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
          {copy.title}
        </h1>

        <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-xl">
          {copy.subtitle}
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <LinkButton href={demoHref('astra')} variant="primary" size="lg">
            {copy.primaryCta}
            <ArrowRight size={17} />
          </LinkButton>
          <LinkButton href={docsHref()} variant="secondary" size="lg">
            <BookOpen size={17} />
            {copy.docsCta}
          </LinkButton>
        </div>
      </div>

      <HeroStage locale={locale} />
    </Container>
  </section>
}

function SiteApp() {
  const locale = useLocale()
  const [theme, setTheme] = useState<Theme>(() => initTheme())

  useEffect(() => {
    document.title = getTitle(locale)
  }, [locale])

  useEffect(() => {
    const id = location.hash.replace(/^#/, '')
    if (!id) return
    document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [])

  function toggleTheme() {
    setTheme(current => applyTheme(current === 'dark' ? 'light' : 'dark'))
  }

  return <div className="min-h-dvh bg-background text-foreground">
    <Header locale={locale} theme={theme} onToggleTheme={toggleTheme} />
    <Hero locale={locale} />
    <LibrariesSection locale={locale} />
    <CapabilitiesSection locale={locale} />
    <QuickstartSection locale={locale} />
    <SiteFooter locale={locale} />
  </div>
}

export function getTitle(locale: Locale) {
  return getSiteContent(locale).title
}

export const bodyClass = 'site-page'
export const Component = SiteApp
