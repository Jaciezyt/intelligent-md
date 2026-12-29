import { useEffect, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Drawer,
  DrawerPopup,
  DrawerTitle,
  Empty,
  IconButton,
  Panel,
  Segmented,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  Textarea
} from '@astrafoundry/design/ui'
import { ArrowUp } from '@astrafoundry/icons/arrow-up'
import { Braces } from '@astrafoundry/icons/braces'
import { ChevronLeft } from '@astrafoundry/icons/chevron-left'
import { ChevronRight } from '@astrafoundry/icons/chevron-right'
import { Copy } from '@astrafoundry/icons/copy'
import { Eye } from '@astrafoundry/icons/eye'
import { FileCode } from '@astrafoundry/icons/file-code'
import { KeyRound } from '@astrafoundry/icons/key-round'
import { MessagesSquare } from '@astrafoundry/icons/messages-square'
import { Moon } from '@astrafoundry/icons/moon'
import { Pause } from '@astrafoundry/icons/pause'
import { Play } from '@astrafoundry/icons/play'
import { Plus } from '@astrafoundry/icons/plus'
import { RotateCcw } from '@astrafoundry/icons/rotate-ccw'
import { SquarePen } from '@astrafoundry/icons/square-pen'
import { Sun } from '@astrafoundry/icons/sun'
import type { BlogExportTarget } from '../shared/export.ts'
import { BrandLogo } from '../shared/logo.tsx'
import { demoHref, docsHref, libraries } from '../shared/playground.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { AstraByokDialog, AstraByokForm } from './byok.tsx'
import { DocumentView } from './document.tsx'
import { samples, topics } from './examples.ts'
import { AstraBlogExportPanel } from './export-panel.tsx'
import { runtime, usePlayground, type Playground } from './session.ts'
import './style.css'

const fixture = import.meta.env.MODE === 'chat-fixture'
type Inspection = { title: string; content: string; messages?: PromptMessage[]; blogExport?: BlogExportTarget }
type Inspect = (data: Inspection) => void

function CopyButton({ text, label = '复制' }: { text: string; label?: string }) {
  const [result, setResult] = useState('')
  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(''), 2000)
    return () => clearTimeout(timer)
  }, [result])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult('已复制')
    } catch {
      setResult('请手动复制')
    }
  }
  return <Button variant="ghost" size="sm" onClick={copy}><Copy size={16} />{result || label}</Button>
}

function Inspector({ data, close }: { data?: Inspection; close: () => void }) {
  return <Drawer side="right" open={!!data} onOpenChange={open => {
    if (!open) close()
  }}>
    <DrawerPopup closeLabel="关闭" className="w-[min(42rem,calc(100vw-1rem))] gap-4">
      <DrawerTitle>{data?.title}</DrawerTitle>
      {data && (data.blogExport ? <AstraBlogExportPanel target={data.blogExport} /> : <>
        <div className="min-h-0 flex-1 overflow-auto">
          {data.messages ? data.messages.map(({ role, content }, i) =>
            <section key={i}><Badge>{role}</Badge><pre className="my-3">{content}</pre></section>
          ) : <pre>{data.content}</pre>}
        </div>
        <div><CopyButton text={data.content} label={data.messages ? '复制消息 JSON' : '复制'} /></div>
      </>)}
    </DrawerPopup>
  </Drawer>
}

function Picker({ sample, loading, select }: Playground) {
  return <div className="flex items-center gap-1">
    <Select value={sample} disabled={loading} onValueChange={value => { if (value !== null) select(value) }}>
      <SelectTrigger aria-label="示例话题" className="w-44">{samples[sample][0]}</SelectTrigger>
      <SelectPopup>
        {samples.map(([label, , id], index) => <SelectItem key={id} value={index}>{label}</SelectItem>)}
      </SelectPopup>
    </Select>
    <IconButton label="上一个示例" variant="ghost" disabled={loading || sample === 0} onClick={() => select(sample - 1)}>
      <ChevronLeft size={18} />
    </IconButton>
    <IconButton label="下一个示例" variant="ghost" disabled={loading || sample === samples.length - 1} onClick={() => select(sample + 1)}>
      <ChevronRight size={18} />
    </IconButton>
    <span className="text-sm tabular-nums text-muted-foreground">{sample + 1} / {samples.length}</span>
  </div>
}

function Toolbar({ page, inspect, openByok }: { page: Playground; inspect: Inspect; openByok: () => void }) {
  const { live, clear, model, byok, sourceMode, format, loading, changeFormat, turns, sample, source } = page
  function contract() {
    const schema = JSON.parse(runtime.generatePrompt({ format }))
    inspect({ title: format.toUpperCase() + ' 组件契约', content: JSON.stringify(schema, null, 2) })
  }
  function openExport() {
    const activeTurn = live ? turns.at(-1) : turns[0]
    if (!activeTurn) return
    inspect({
      title: '导出博客 MDX / MDC',
      content: '',
      blogExport: {
        session: activeTurn.session,
        format: activeTurn.format,
        title: live ? activeTurn.question : samples[sample][0]
      }
    })
  }
  return <div className="astra-row astra-toolbar">
    {live ? <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={clear}><Plus size={17} />新对话</Button>
      {sourceMode !== 'proxy' && <Button variant="ghost" size="sm" onClick={openByok}>
        <KeyRound size={15} />{byok ? '模型凭据' : '配置凭据'}
      </Button>}
      {model && <span className="truncate text-sm text-muted-foreground">
        {(sourceMode === 'byok' ? 'BYOK · ' : '') + model}
      </span>}
    </div> : <Picker {...page} />}
    <div className="flex items-center gap-3">
      {turns.length > 0 && <Button variant="secondary" size="sm" disabled={loading || (!live && !source.trim())} onClick={openExport}>
        导出博客
      </Button>}
      <Button variant="ghost" size="sm" onClick={contract}><Braces size={17} />组件契约</Button>
      <fieldset disabled={loading}>
        <Segmented label="文档格式" value={format} onValueChange={changeFormat}
          options={[{ value: 'mdx', label: 'MDX' }, { value: 'mdc', label: 'MDC' }]} />
      </fieldset>
    </div>
  </div>
}

function Editor({ turns, source, loading, replay, stop, edit, sample, format, inspect }: Playground & { inspect: Inspect }) {
  const turn = turns[0]
  return <div className="astra-grid" key={sample + format}>
    <Panel material="flat" className="astra-pane">
      <div className="astra-row pane-header">
        <h2><FileCode size={19} />源码</h2>
        <div className="flex">
          <Button variant="ghost" size="sm" disabled={loading} onClick={() => edit()}><RotateCcw size={16} />重置</Button>
          <CopyButton text={source} />
          {turn && <Button variant="ghost" size="sm" disabled={loading || !source.trim()} onClick={() => inspect({
            title: '导出博客 MDX / MDC',
            content: '',
            blogExport: { session: turn.session, format, title: samples[sample][0] }
          })}>导出博客</Button>}
        </div>
      </div>
      <Textarea className="astra-editor" aria-label="文档源码" value={source} readOnly={loading} spellCheck={false}
        onChange={e => edit(e.target.value)} />
    </Panel>
    <Panel material="flat" className="astra-pane">
      <div className="astra-row pane-header">
        <h2><Eye size={19} />实时预览</h2>
        {loading
          ? <Button size="sm" variant="secondary" onClick={stop}><Pause size={15} />停止回放</Button>
          : <Button size="sm" disabled={!source.trim()} onClick={replay}><Play size={15} />流式回放</Button>}
      </div>
      <div className="astra-preview">
        {turn && source.trim() ? <DocumentView key={turn.id} turn={turn} /> : <Empty title="输入源码开始预览" />}
      </div>
    </Panel>
  </div>
}

function Chat({ page, inspect }: { page: Playground; inspect: Inspect }) {
  const { draft, setDraft, model, byok, sourceMode, setCredentials, loading, turns, thread, send, stop } = page
  if (model === undefined && import.meta.env.DEV) return <Empty title="连接本机服务…" />
  if (!model) {
    return <AstraByokForm inline initial={byok} onSave={setCredentials} />
  }
  return <>
    <div ref={thread} className="astra-thread">
      {turns.length === 0 && <Empty icon={<MessagesSquare size={28} />} title="今天想探索什么？" description="选择下方话题，或写下你的问题。" />}
      {turns.map((turn, index) => {
        const last = index === turns.length - 1
        const busy = last && loading
        const title = turn.format.toUpperCase() + ' 原文'
        const messages = turn.prompt
        return <Card key={turn.id} className="mb-4 flex flex-col gap-4">
          <h2 className="font-medium whitespace-pre-wrap">{turn.question}</h2>
          {busy && <Badge role="status" tone="info">生成中…</Badge>}
          <DocumentView turn={turn} />
          <div className="flex flex-wrap">
            {messages && <Button size="sm" variant="ghost" onClick={() =>
              inspect({ title: '实际 Prompt', content: JSON.stringify(messages, null, 2), messages })}>实际 Prompt</Button>}
            {!busy && <Button size="sm" variant="ghost" onClick={() => inspect({ title, content: turn.source })}>{title}</Button>}
            {!busy && <Button size="sm" variant="ghost" onClick={() => inspect({
              title: '导出博客 MDX / MDC',
              content: '',
              blogExport: { session: turn.session, format: turn.format, title: turn.question }
            })}>导出博客</Button>}
            {last && !busy && <Button size="sm" variant="ghost" onClick={() => send(true)}>重新生成</Button>}
          </div>
        </Card>
      })}
    </div>
    <footer className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap gap-2">
        {topics.map(([label, question]) => <Button variant="secondary" size="sm" key={label} onClick={() => {
          setDraft(question)
          document.getElementById('composer')?.focus()
        }}>{label}</Button>)}
      </div>
      <div className="flex items-end gap-3">
        <Textarea id="composer" aria-label="消息" autoFocus maxLength={8000} className="max-h-40 min-h-20 resize-none"
          placeholder="输入问题，Shift + Enter 换行" value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }} />
        {loading ? <Button variant="secondary" onClick={stop}>停止生成</Button>
          : <Button disabled={!draft.trim()} onClick={() => send()}><ArrowUp size={17} />发送</Button>}
      </div>
      <small className="text-muted-foreground">
        {sourceMode === 'byok'
          ? '当前使用你的浏览器自定义凭据直连模型接口'
          : (fixture ? '本地模拟仅返回预设内容' : '问题和当前对话历史将发送给本机代理配置的模型')}
      </small>
    </footer>
  </>
}

function AstraPlayground() {
  const page = usePlayground()
  const [panel, inspect] = useState<Inspection>()
  const [byokOpen, setByokOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => initTheme())

  return <div className="astra-shell">
    <header className="astra-row astra-bar">
      <div className="flex flex-wrap items-center gap-4">
        <a className="flex items-center gap-2 text-lg font-semibold tracking-tight" href="./">
          <BrandLogo size={22} />intelligent-md
        </a>
        <nav aria-label="UI 库切换" className="flex items-center gap-1 rounded-full bg-secondary p-1">
          {libraries.map(lib => (
            <a
              key={lib.id}
              href={demoHref(lib.id, { chat: page.live, format: page.format })}
              aria-current={lib.id === 'astra' ? 'page' : undefined}
              className={
                'rounded-full px-3 py-1 text-xs font-medium transition-colors ' +
                (lib.id === 'astra' ? 'bg-card text-foreground shadow-1' : 'text-muted-foreground hover:text-foreground')
              }
            >
              {lib.label}
            </a>
          ))}
          <a
            href={docsHref()}
            className="rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            文档
          </a>
        </nav>
      </div>
      <div className="flex items-center gap-2">
        <IconButton
          label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          variant="ghost"
          size="sm"
          onClick={() => setTheme(current => applyTheme(current === 'dark' ? 'light' : 'dark'))}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <Segmented label="模式" value={page.live ? 'chat' : 'editor'} onValueChange={v => page.switchMode(v === 'chat')}
          options={[
            { value: 'editor', label: '示例编辑', icon: <SquarePen size={16} /> },
            { value: 'chat', label: fixture ? '本地对话' : '模型对话', icon: <MessagesSquare size={16} /> }
          ]} />
      </div>
    </header>
    <div className={page.live ? 'workspace conversation' : 'workspace'}>
      <Toolbar page={page} inspect={inspect} openByok={() => setByokOpen(true)} />
      {page.live ? <Chat page={page} inspect={inspect} /> : <Editor {...page} inspect={inspect} />}
    </div>
    <Inspector data={panel} close={() => inspect(undefined)} />
    <AstraByokDialog
      open={byokOpen}
      onOpenChange={setByokOpen}
      initial={page.byok}
      onSave={page.setCredentials}
      onClear={page.removeCredentials}
    />
  </div>
}

export const title = 'AstraFoundry React Playground · intelligent-md'
export const bodyClass = 'astra-page'
export const Component = AstraPlayground
