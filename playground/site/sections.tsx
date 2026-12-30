import type { ComponentPropsWithoutRef } from 'react'
import {
  Badge,
  Card,
  CardDescription,
  CardTitle,
  Container,
  LinkButton,
  Separator,
  SiteFooterShell,
  Tab,
  TabPanel,
  Tabs,
  TabsList
} from '@astrafoundry/design/ui'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { Blocks } from '@astrafoundry/icons/blocks'
import { BookOpen } from '@astrafoundry/icons/book-open'
import { Braces } from '@astrafoundry/icons/braces'
import { Check } from '@astrafoundry/icons/check'
import { Cpu } from '@astrafoundry/icons/cpu'
import { GitCompare } from '@astrafoundry/icons/git-compare'
import { MessagesSquare } from '@astrafoundry/icons/messages-square'
import { ShieldCheck } from '@astrafoundry/icons/shield-check'
import { Zap } from '@astrafoundry/icons/zap'
import { AstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import type { Locale } from '../shared/i18n.ts'
import { BrandLogo, GitHubIcon } from '../shared/logo.tsx'
import { demoHref, docsHref, githubHref, homeHref } from '../shared/playground.ts'
import { getSiteContent } from './content.ts'

const capabilityIcons = {
  blocks: Blocks,
  zap: Zap,
  'git-compare': GitCompare,
  'shield-check': ShieldCheck,
  braces: Braces,
  cpu: Cpu
} as const

export function LibrariesSection({ locale }: { locale: Locale }) {
  const section = getSiteContent(locale).libraries
  return <section id="libraries" className="scroll-mt-24 py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          {section.heading}
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          {section.subtitle}
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {section.items.map(lib => (
          <Card key={lib.id} emphasis={lib.emphasis} className="flex flex-col justify-between gap-6 p-6 sm:p-7">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="success">{lib.framework}</Badge>
                <span className="text-xs font-medium tabular-nums text-muted-foreground">{lib.examplesCount}</span>
              </div>
              <div>
                <CardTitle className="text-xl">{lib.name}</CardTitle>
                <CardDescription className="mt-1 text-sm">{lib.subtitle}</CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lib.stack.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{lib.description}</p>
              <Separator />
              <ul className="flex flex-col gap-2 text-sm text-foreground">
                {lib.highlights.map(item => (
                  <li key={item} className="flex items-start gap-2">
                    <Check size={15} className="mt-0.5 shrink-0 text-success" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <LinkButton href={demoHref(lib.id)} variant={lib.emphasis === 'focus' ? 'primary' : 'secondary'} className="flex-1 justify-center">
                {section.openDemo(lib.name)}
                <ArrowRight size={15} />
              </LinkButton>
              <LinkButton href={demoHref(lib.id, { chat: true })} variant="ghost" aria-label={section.chatAria(lib.name)}>
                <MessagesSquare size={15} />
                {section.chatLabel}
              </LinkButton>
            </div>
          </Card>
        ))}
      </div>
    </Container>
  </section>
}

export function CapabilitiesSection({ locale }: { locale: Locale }) {
  const section = getSiteContent(locale).capabilities
  return <section id="capabilities" className="scroll-mt-24 border-t border-border py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          {section.heading}
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          {section.subtitle}
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {section.items.map(item => {
          const Icon = capabilityIcons[item.icon]
          return <Card key={item.title} className="flex flex-col gap-3 p-6">
            <div className="grid size-10 place-items-center rounded-xl bg-secondary text-foreground">
              <Icon size={20} />
            </div>
            <CardTitle className="text-lg">{item.title}</CardTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
          </Card>
        })}
      </div>
    </Container>
  </section>
}

export function QuickstartSection({ locale }: { locale: Locale }) {
  const section = getSiteContent(locale).quickstart
  return <section id="quickstart" className="scroll-mt-24 border-t border-border py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          {section.heading}
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          {section.subtitle}
        </p>
      </div>

      <Tabs defaultValue="react-astra" className="mt-8">
        <div className="max-w-full overflow-x-auto scrollbar-hide">
          <TabsList variant="segmented">
            {section.tabs.map(tab => <Tab key={tab.id} value={tab.id}>{tab.label}</Tab>)}
          </TabsList>
        </div>
        {section.tabs.map(tab => (
          <TabPanel key={tab.id} value={tab.id} className="mt-4">
            <AstraCodeBlock
              code={tab.code}
              lang={tab.lang}
              filename={tab.label}
              labels={section.codeLabels}
              maxHeight={640}
            />
          </TabPanel>
        ))}
      </Tabs>

      <Card emphasis="quiet" className="mt-6 flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-center">
        <div className="flex max-w-2xl flex-col gap-1.5">
          <span className="text-base font-medium text-foreground">{section.docsCardTitle}</span>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {section.docsCardBody}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <LinkButton href={docsHref()} variant="secondary" size="sm">
            <BookOpen size={14} />
            {section.browseDocs}
          </LinkButton>
          <LinkButton href={docsHref('api')} variant="ghost" size="sm">
            {section.apiRef}
            <ArrowRight size={13} />
          </LinkButton>
        </div>
      </Card>
    </Container>
  </section>
}

function FooterAnchor({ href, ...props }: ComponentPropsWithoutRef<'a'>) {
  const external = typeof href === 'string' && /^https?:\/\//i.test(href)
  return <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})} {...props} />
}

export function SiteFooter({ locale }: { locale: Locale }) {
  const footer = getSiteContent(locale).footer
  return <SiteFooterShell
    linkAs={FooterAnchor}
    brand={<a href={homeHref()} className="flex items-center gap-2 font-semibold tracking-tight text-foreground">
      <BrandLogo size={20} />
      <span>intelligent-md</span>
    </a>}
    tagline={footer.tagline}
    columns={[
      {
        title: footer.demosTitle,
        links: [
          { label: 'AstraFoundry (React 19)', href: demoHref('astra') },
          { label: 'Element Plus (Vue 3)', href: demoHref('element') },
          { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
        ]
      },
      {
        title: footer.chatTitle,
        links: [
          { label: footer.chatNames.astra, href: demoHref('astra', { chat: true }) },
          { label: footer.chatNames.element, href: demoHref('element', { chat: true }) },
          { label: footer.chatNames.reka, href: demoHref('reka', { chat: true }) }
        ]
      },
      {
        title: footer.docsTitle,
        links: footer.docsLinks.map(item => ({ label: item.label, href: docsHref(item.id) }))
      },
      {
        title: footer.openSourceTitle,
        links: [
          { label: 'GitHub', href: githubHref },
          { label: 'AstraFoundry · MDC', href: demoHref('astra', { format: 'mdc' }) },
          { label: 'Element Plus · MDC', href: demoHref('element', { format: 'mdc' }) },
          { label: 'Reka UI · MDC', href: demoHref('reka', { format: 'mdc' }) }
        ]
      }
    ]}
    legal={<a
      href={githubHref}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
    >
      <GitHubIcon size={15} />
      <span>Jaciezyt/intelligent-md</span>
    </a>}
    watermark={<span className="text-[clamp(2.75rem,11vw,10.5rem)] tracking-tight">intelligent-md</span>}
  />
}
