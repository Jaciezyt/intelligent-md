import { useEffect, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Empty,
  IconButton,
  LocaleSwitch,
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
import { buildLocaleLinks, useLocale, type Locale } from '../shared/i18n.ts'
import { BrandLogo } from '../shared/logo.tsx'
import { playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { docsHref, homeHref } from '../shared/playground.ts'
import { applyTheme, initTheme, type Theme } from '../shared/theme.ts'
import { AstraByokDialog, AstraByokForm } from './byok.tsx'
import { DocumentView } from './document.tsx'
import { samples, topics } from './examples.ts'
import { CopyButton, Inspector, type Inspect, type Inspection } from './inspector.tsx'
import { usePlayground, type Playground } from './session.ts'
import './style.css'

const fixture = import.meta.env.MODE === 'chat-fixture'

function Picker({ page, locale }: { page: Playground; locale: Locale }) {
  const { sample, loading, select } = page
  const copy = playgroundCopy[locale]
  const currentTitle = sampleTitle('astra', samples[sample][2], samples[sample][0], locale)
  return <div className="flex items-center gap-1">
    <Select value={sample} disabled={loading} onValueChange={value => { if (value !== null) select(value) }}>
      <SelectTrigger aria-label={copy.samplePickerAria} className="w-44">{currentTitle}</SelectTrigger>
      <SelectPopup>
        {samples.map(([label, , id], index) => (
          <SelectItem key={id} value={index}>{sampleTitle('astra', id, label, locale)}</SelectItem>
        ))}
      </SelectPopup>
    </Select>
    <IconButton label={copy.prevSample} variant="ghost" disabled={loading || sample === 0} onClick={() => select(sample - 1)}>
      <ChevronLeft size={18} />
    </IconButton>
    <IconButton label={copy.nextSample} variant="ghost" disabled={loading || sample === samples.length - 1} onClick={() => select(sample + 1)}>
      <ChevronRight size={18} />
    </IconButton>
    <span className="text-sm tabular-nums text-muted-foreground">{sample + 1} / {samples.length}</span>
  </div>
}

function Toolbar({ page, locale, inspect, openByok }: {
  page: Playground
  locale: Locale
  inspect: Inspect
  openByok: () => void
}) {
  const { live, clear, model, byok, sourceMode, format, loading, changeFormat, turns, sample, source, runtime } = page
  const copy = playgroundCopy[locale]
  function contract() {
    const schema = JSON.parse(runtime.generatePrompt({ format }))
    inspect({ title: copy.contractTitle(format.toUpperCase()), content: JSON.stringify(schema, null, 2) })
  }
  function openExport() {
    const activeTurn = live ? turns.at(-1) : turns[0]
    if (!activeTurn) return
    inspect({
      title: copy.exportTitle,
      content: '',
      blogExport: {
        session: activeTurn.session,
        format: activeTurn.format,
        title: live ? activeTurn.question : sampleTitle('astra', samples[sample][2], samples[sample][0], locale)
      }
    })
  }
  return <div className="astra-row astra-toolbar">
    {live ? <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={clear}><Plus size={17} />{copy.newChat}</Button>
      {sourceMode !== 'proxy' && <Button variant="ghost" size="sm" onClick={openByok}>
        <KeyRound size={15} />{byok ? copy.credentials : copy.setCredentials}
      </Button>}
      {model && <span className="truncate text-sm text-muted-foreground">
        {(sourceMode === 'byok' ? 'BYOK · ' : '') + model}
      </span>}
    </div> : <Picker page={page} locale={locale} />}
    <div className="flex items-center gap-3">
      {turns.length > 0 && <Button variant="secondary" size="sm" disabled={loading || (!live && !source.trim())} onClick={openExport}>
        {copy.exportBlog}
      </Button>}
      <Button variant="ghost" size="sm" onClick={contract}><Braces size={17} />{copy.contract}</Button>
      <fieldset disabled={loading}>
        <Segmented label={copy.formatLabel} value={format} onValueChange={changeFormat}
          options={[{ value: 'mdx', label: 'MDX' }, { value: 'mdc', label: 'MDC' }]} />
      </fieldset>
    </div>
  </div>
}

function Editor({ page, locale, inspect }: { page: Playground; locale: Locale; inspect: Inspect }) {
  const { turns, source, loading, replay, stop, edit, sample, format } = page
  const copy = playgroundCopy[locale]
  const turn = turns[0]
  return <div className="astra-grid" key={sample + format}>
    <Panel material="flat" className="astra-pane">
      <div className="astra-row pane-header">
        <h2><FileCode size={19} />{copy.sourceHeading}</h2>
        <div className="flex">
          <Button variant="ghost" size="sm" disabled={loading} onClick={() => edit()}><RotateCcw size={16} />{copy.reset}</Button>
          <CopyButton text={source} locale={locale} />
          {turn && <Button variant="ghost" size="sm" disabled={loading || !source.trim()} onClick={() => inspect({
            title: copy.exportTitle,
            content: '',
            blogExport: {
              session: turn.session,
              format,
              title: sampleTitle('astra', samples[sample][2], samples[sample][0], locale)
            }
          })}>{copy.exportBlog}</Button>}
        </div>
      </div>
      <Textarea className="astra-editor" aria-label={copy.sourceAria} value={source} readOnly={loading} spellCheck={false}
        onChange={e => edit(e.target.value)} />
    </Panel>
    <Panel material="flat" className="astra-pane">
      <div className="astra-row pane-header">
        <h2><Eye size={19} />{copy.previewHeading}</h2>
        {loading
          ? <Button size="sm" variant="secondary" onClick={stop}><Pause size={15} />{copy.stopReplay}</Button>
          : <Button size="sm" disabled={!source.trim()} onClick={replay}><Play size={15} />{copy.replay}</Button>}
      </div>
      <div className="astra-preview">
        {turn && source.trim() ? <DocumentView key={turn.id} turn={turn} /> : <Empty title={copy.emptyPreview} />}
      </div>
    </Panel>
  </div>
}

function Chat({ page, locale, inspect }: { page: Playground; locale: Locale; inspect: Inspect }) {
  const { draft, setDraft, model, byok, sourceMode, setCredentials, loading, turns, thread, send, stop } = page
  const copy = playgroundCopy[locale]
  if (model === undefined && import.meta.env.DEV) return <Empty title={copy.connecting} />
  if (!model) {
    return <AstraByokForm inline locale={locale} initial={byok} onSave={setCredentials} />
  }
  let hint: string = copy.hintProxy
  if (sourceMode === 'byok') hint = copy.hintByok
  else if (fixture) hint = copy.hintFixture

  return <>
    <div ref={thread} className="astra-thread">
      {turns.length === 0 && <Empty icon={<MessagesSquare size={28} />} title={copy.chatEmptyTitle} description={copy.chatEmptyDesc} />}
      {turns.map((turn, index) => {
        const last = index === turns.length - 1
        const busy = last && loading
        const title = copy.rawSource(turn.format.toUpperCase())
        const messages = turn.prompt
        return <Card key={turn.id} className="mb-4 flex flex-col gap-4">
          <h2 className="font-medium whitespace-pre-wrap">{turn.question}</h2>
          {busy && <Badge role="status" tone="info">{copy.generating}</Badge>}
          <DocumentView turn={turn} />
          <div className="flex flex-wrap">
            {messages && <Button size="sm" variant="ghost" onClick={() =>
              inspect({ title: copy.actualPrompt, content: JSON.stringify(messages, null, 2), messages })}>{copy.actualPrompt}</Button>}
            {!busy && <Button size="sm" variant="ghost" onClick={() => inspect({ title, content: turn.source })}>{title}</Button>}
            {!busy && <Button size="sm" variant="ghost" onClick={() => inspect({
              title: copy.exportTitle,
              content: '',
              blogExport: { session: turn.session, format: turn.format, title: turn.question }
            })}>{copy.exportBlog}</Button>}
            {last && !busy && <Button size="sm" variant="ghost" onClick={() => send(true)}>{copy.regenerate}</Button>}
          </div>
        </Card>
      })}
    </div>
    <footer className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap gap-2">
        {topics.map(([label, question, id]) => <Button variant="secondary" size="sm" key={id} onClick={() => {
          setDraft(question)
          document.getElementById('composer')?.focus()
        }}>{sampleTitle('astra', id, label, locale)}</Button>)}
      </div>
      <div className="flex items-end gap-3">
        <Textarea id="composer" aria-label={copy.messageAria} autoFocus maxLength={8000} className="max-h-40 min-h-20 resize-none"
          placeholder={copy.messagePlaceholder} value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }} />
        {loading ? <Button variant="secondary" onClick={stop}>{copy.stopGenerate}</Button>
          : <Button disabled={!draft.trim()} onClick={() => send()}><ArrowUp size={17} />{copy.send}</Button>}
      </div>
      <small className="text-muted-foreground">{hint}</small>
    </footer>
  </>
}

function AstraPlayground() {
  const locale = useLocale()
  const copy = playgroundCopy[locale]
  const page = usePlayground(locale)
  const [panel, inspect] = useState<Inspection>()
  const [byokOpen, setByokOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => initTheme())

  useEffect(() => {
    document.title = copy.astraTitle
  }, [copy.astraTitle])

  return <div className="astra-shell">
    <header className="astra-row astra-bar">
      <div className="flex flex-wrap items-center gap-4">
        <a className="flex items-center gap-2 text-lg font-semibold tracking-tight" href={homeHref()}>
          <BrandLogo size={22} />intelligent-md
        </a>
        <nav aria-label={copy.navAria} className="flex items-center gap-5">
          <a
            href={docsHref()}
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {copy.docs}
          </a>
        </nav>
      </div>
      <div className="flex items-center gap-2">
        <LocaleSwitch label={copy.localeLabel} links={buildLocaleLinks(locale)} className="size-8" />
        <IconButton
          label={theme === 'dark' ? copy.toLight : copy.toDark}
          variant="ghost"
          size="sm"
          onClick={() => setTheme(current => applyTheme(current === 'dark' ? 'light' : 'dark'))}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <Segmented label={copy.modeLabel} value={page.live ? 'chat' : 'editor'} onValueChange={v => page.switchMode(v === 'chat')}
          options={[
            { value: 'editor', label: copy.modeEditor, icon: <SquarePen size={16} /> },
            { value: 'chat', label: fixture ? copy.modeChatProxy : copy.modeChatLive, icon: <MessagesSquare size={16} /> }
          ]} />
      </div>
    </header>
    <div className={page.live ? 'workspace conversation' : 'workspace'}>
      <Toolbar page={page} locale={locale} inspect={inspect} openByok={() => setByokOpen(true)} />
      {page.live ? <Chat page={page} locale={locale} inspect={inspect} /> : <Editor page={page} locale={locale} inspect={inspect} />}
    </div>
    <Inspector data={panel} locale={locale} close={() => inspect(undefined)} />
    <AstraByokDialog
      open={byokOpen}
      onOpenChange={setByokOpen}
      initial={page.byok}
      locale={locale}
      onSave={page.setCredentials}
      onClear={page.removeCredentials}
    />
  </div>
}

export function getTitle(locale: Locale) {
  return playgroundCopy[locale].astraTitle
}

export const bodyClass = 'astra-page'
export const Component = AstraPlayground
