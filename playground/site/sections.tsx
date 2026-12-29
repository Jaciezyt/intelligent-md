import { useEffect, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardTitle,
  Container,
  LinkButton,
  Panel,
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
import { Copy } from '@astrafoundry/icons/copy'
import { Cpu } from '@astrafoundry/icons/cpu'
import { GitCompare } from '@astrafoundry/icons/git-compare'
import { MessagesSquare } from '@astrafoundry/icons/messages-square'
import { ShieldCheck } from '@astrafoundry/icons/shield-check'
import { Terminal } from '@astrafoundry/icons/terminal'
import { Zap } from '@astrafoundry/icons/zap'
import { HighlightedCode } from '../shared/highlight.tsx'
import { BrandLogo } from '../shared/logo.tsx'
import { demoHref, docsHref } from '../shared/playground.ts'
import { capabilities, libraryShowcases, quickstartTabs } from './content.ts'

const capabilityIcons = {
  blocks: Blocks,
  zap: Zap,
  'git-compare': GitCompare,
  'shield-check': ShieldCheck,
  braces: Braces,
  cpu: Cpu
} as const

function CopyCodeButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch { /* Clipboard unavailable in non-secure contexts. */ }
  }
  return <Button size="sm" variant="ghost" onClick={copy}>
    {copied ? <Check size={14} /> : <Copy size={14} />}
    {copied ? '已复制' : '复制代码'}
  </Button>
}

export function LibrariesSection() {
  return <section id="libraries" className="scroll-mt-24 py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          一套引擎，无缝接入主流 UI 库
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          不再维护自定义演示组件。下方每个 Playground 均直接接入真实的第三方 UI 库，并附带可编辑源码、流式回放、契约检查与多轮对话。
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {libraryShowcases.map(lib => (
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
                进入 {lib.name} Demo
                <ArrowRight size={15} />
              </LinkButton>
              <LinkButton href={demoHref(lib.id, { chat: true })} variant="ghost" aria-label={`${lib.name} 模型对话`}>
                <MessagesSquare size={15} />
                对话
              </LinkButton>
            </div>
          </Card>
        ))}
      </div>
    </Container>
  </section>
}

export function CapabilitiesSection() {
  return <section id="capabilities" className="scroll-mt-24 border-t border-border py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          专为流式生成场景设计的组件协议
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          解析器、运行时和框架渲染器分层解耦。核心包零 DOM、零框架依赖，面向大模型流式输出的各类边界情况做了完整容错。
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {capabilities.map(item => {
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

export function QuickstartSection() {
  return <section id="quickstart" className="scroll-mt-24 border-t border-border py-20 sm:py-24">
    <Container size="wide">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl tracking-tight text-foreground sm:text-5xl">
          把现有组件注册成声明式标签
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          无需改造业务组件源码，通过注册表完成字段映射与类型契约即可同时获得解析校验、流式渲染与大模型 Prompt Schema。
        </p>
      </div>

      <Tabs defaultValue="react-astra" className="mt-8">
        <div className="max-w-full overflow-x-auto scrollbar-hide">
          <TabsList variant="segmented">
            {quickstartTabs.map(tab => <Tab key={tab.id} value={tab.id}>{tab.label}</Tab>)}
          </TabsList>
        </div>
        {quickstartTabs.map(tab => (
          <TabPanel key={tab.id} value={tab.id} className="mt-4">
            <Panel material="flat" className="overflow-hidden p-0">
              <div className="flex h-12 items-center justify-between border-b border-border px-4">
                <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Terminal size={14} />
                  {tab.label}
                </span>
                <CopyCodeButton text={tab.code} />
              </div>
              <HighlightedCode code={tab.code} lang={tab.lang} className="site-code p-5 sm:p-6" />
            </Panel>
          </TabPanel>
        ))}
      </Tabs>

      <Card emphasis="quiet" className="mt-6 flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-center">
        <div className="flex max-w-2xl flex-col gap-1.5">
          <span className="text-base font-medium text-foreground">查看完整文档</span>
          <p className="text-sm leading-relaxed text-muted-foreground">
            了解包架构与按需组合、组件契约、流式容错、博客站移植、官方套件、API 参考以及本机代理 / BYOK 对话联调指南。
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <LinkButton href={docsHref()} variant="secondary" size="sm">
            <BookOpen size={14} />
            浏览文档
          </LinkButton>
          <LinkButton href={docsHref('api')} variant="ghost" size="sm">
            API 参考
            <ArrowRight size={13} />
          </LinkButton>
        </div>
      </Card>
    </Container>
  </section>
}

export function SiteFooter() {
  return <SiteFooterShell
    brand={<a href="./" className="flex items-center gap-2 font-semibold tracking-tight text-foreground">
      <BrandLogo size={20} />
      <span>intelligent-md</span>
    </a>}
    tagline="面向 Vue 3 与 React 18/19 的流式 Markdown 交互式组件引擎。"
    columns={[
      {
        title: 'UI 库 Demo',
        links: [
          { label: 'AstraFoundry (React 19)', href: demoHref('astra') },
          { label: 'Element Plus (Vue 3)', href: demoHref('element') },
          { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
        ]
      },
      {
        title: '对话联调',
        links: [
          { label: 'AstraFoundry 对话', href: demoHref('astra', { chat: true }) },
          { label: 'Element Plus 对话', href: demoHref('element', { chat: true }) },
          { label: 'Reka UI 对话', href: demoHref('reka', { chat: true }) }
        ]
      },
      {
        title: '使用文档',
        links: [
          { label: '快速上手', href: docsHref('getting-started') },
          { label: '组件与 UI 库适配', href: docsHref('components') },
          { label: '流式渲染与容错', href: docsHref('streaming') },
          { label: '博客站无缝移植', href: docsHref('blog-portability') },
          { label: '官方套件指南', href: docsHref('kits') },
          { label: 'API 参考', href: docsHref('api') }
        ]
      },
      {
        title: '双格式直达',
        links: [
          { label: 'AstraFoundry · MDC', href: demoHref('astra', { format: 'mdc' }) },
          { label: 'Element Plus · MDC', href: demoHref('element', { format: 'mdc' }) },
          { label: 'Reka UI · MDC', href: demoHref('reka', { format: 'mdc' }) }
        ]
      }
    ]}
    watermark={<span className="text-[clamp(2.75rem,11vw,10.5rem)] tracking-tight">intelligent-md</span>}
  />
}
