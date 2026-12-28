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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TabPanel,
  Tabs,
  TabsList
} from '@astrafoundry/design/ui'
import { ArrowRight } from '@astrafoundry/icons/arrow-right'
import { Blocks } from '@astrafoundry/icons/blocks'
import { Braces } from '@astrafoundry/icons/braces'
import { Check } from '@astrafoundry/icons/check'
import { Copy } from '@astrafoundry/icons/copy'
import { Cpu } from '@astrafoundry/icons/cpu'
import { GitCompare } from '@astrafoundry/icons/git-compare'
import { Layers } from '@astrafoundry/icons/layers'
import { MessagesSquare } from '@astrafoundry/icons/messages-square'
import { ShieldCheck } from '@astrafoundry/icons/shield-check'
import { Terminal } from '@astrafoundry/icons/terminal'
import { Zap } from '@astrafoundry/icons/zap'
import { demoHref } from '../shared/playground.ts'
import { capabilities, libraryShowcases, packagesTable, quickstartTabs } from './content.ts'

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
        <Badge variant="outline" tone="info">现成 UI 库接入示例</Badge>
        <h2 className="mt-4 font-display text-3xl tracking-tight text-foreground sm:text-5xl">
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
        <Badge variant="outline">核心能力</Badge>
        <h2 className="mt-4 font-display text-3xl tracking-tight text-foreground sm:text-5xl">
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
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
        <div className="min-w-0">
          <Badge variant="outline" tone="info">快速接入</Badge>
          <h2 className="mt-4 font-display text-3xl tracking-tight text-foreground sm:text-4xl">
            把现有组件注册成声明式标签
          </h2>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
            无需改造业务组件源码，通过注册表完成字段映射与类型契约即可同时获得解析校验、流式渲染与大模型 Prompt Schema。
          </p>

          <Tabs defaultValue="vue-element" className="mt-8">
            <div className="max-w-full overflow-x-auto scrollbar-hide">
              <TabsList variant="segmented">
                {quickstartTabs.map(tab => <Tab key={tab.id} value={tab.id}>{tab.label}</Tab>)}
              </TabsList>
            </div>
            {quickstartTabs.map(tab => (
              <TabPanel key={tab.id} value={tab.id} className="mt-4">
                <Panel material="flat" className="overflow-hidden p-0">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                    <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Terminal size={14} />
                      {tab.label}
                    </span>
                    <CopyCodeButton text={tab.code} />
                  </div>
                  <pre className="site-code p-4 sm:p-5">{tab.code}</pre>
                </Panel>
              </TabPanel>
            ))}
          </Tabs>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <Badge variant="outline">包架构</Badge>
            <h3 className="mt-4 font-display text-2xl tracking-tight text-foreground sm:text-3xl">
              按需组合的工作区模块
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              核心解析与会话层可运行于 Node、Edge 或任意前端框架，官方函数图与地图套件同时提供 Vue 与 React 入口。
            </p>
          </div>

          <Card className="max-w-full overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>包名</TableHead>
                  <TableHead>职责</TableHead>
                  <TableHead align="end">环境</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {packagesTable.map(pkg => (
                  <TableRow key={pkg.name}>
                    <TableCell className="py-3 font-mono text-xs whitespace-nowrap">{pkg.name}</TableCell>
                    <TableCell className="py-3 text-sm leading-snug text-muted-foreground">{pkg.role}</TableCell>
                    <TableCell align="end" className="py-3 whitespace-nowrap">
                      <Badge variant="outline">{pkg.env}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card emphasis="quiet" className="flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">灵活的对话模型接入</span>
              <Badge tone="success">本地代理 &amp; BYOK</Badge>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              本地开发配置 <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">.env.local</code> 或运行{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">pnpm dev:chat</code> 自动启用服务端代理；静态部署时也可在各 Demo 的对话模式中直接填写自己的 OpenAI 兼容接口凭据。
            </p>
          </Card>
        </div>
      </div>
    </Container>
  </section>
}

export function SiteFooter() {
  return <SiteFooterShell
    brand={<a href="./" className="flex items-center gap-2 font-semibold tracking-tight text-foreground">
      <Layers size={20} />
      <span>intelligent-md</span>
    </a>}
    tagline="面向 Vue 3 与 React 18/19 的流式 Markdown 交互式组件引擎。"
    columns={[
      {
        title: 'UI 库 Demo',
        links: [
          { label: 'Element Plus (Vue 3)', href: demoHref('element') },
          { label: 'AstraFoundry (React 19)', href: demoHref('astra') },
          { label: 'Reka UI (Vue 3)', href: demoHref('reka') }
        ]
      },
      {
        title: '对话联调',
        links: [
          { label: 'Element Plus 对话', href: demoHref('element', { chat: true }) },
          { label: 'AstraFoundry 对话', href: demoHref('astra', { chat: true }) },
          { label: 'Reka UI 对话', href: demoHref('reka', { chat: true }) }
        ]
      },
      {
        title: '页面导航',
        links: [
          { label: '交互式预览', href: '#live-demo' },
          { label: 'UI 库示例', href: '#libraries' },
          { label: '核心能力', href: '#capabilities' },
          { label: '快速接入', href: '#quickstart' }
        ]
      },
      {
        title: '双格式直达',
        links: [
          { label: 'Element Plus · MDC', href: demoHref('element', { format: 'mdc' }) },
          { label: 'AstraFoundry · MDC', href: demoHref('astra', { format: 'mdc' }) },
          { label: 'Reka UI · MDC', href: demoHref('reka', { format: 'mdc' }) }
        ]
      }
    ]}
    legal="intelligent-md · 零内置 UI 绑定，纯现成组件库接入演示"
    watermark={<span className="text-[clamp(2.75rem,11vw,10.5rem)] tracking-tight">intelligent-md</span>}
  />
}
