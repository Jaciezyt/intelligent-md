import { useEffect, useState } from 'react'
import { Badge, Button, Drawer, DrawerPopup, DrawerTitle } from '@astrafoundry/design/ui'
import { Copy } from '@astrafoundry/icons/copy'
import type { BlogExportTarget } from '../shared/export.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'
import type { PromptMessage } from '../shared/stream.ts'
import { AstraBlogExportPanel } from './export-panel.tsx'

export type Inspection = {
  title: string
  content: string
  messages?: PromptMessage[]
  blogExport?: BlogExportTarget
}

export type Inspect = (data: Inspection) => void

export function CopyButton({ text, locale, label }: { text: string; locale: Locale; label?: string }) {
  const copy = playgroundCopy[locale]
  const [result, setResult] = useState('')
  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(''), 2000)
    return () => clearTimeout(timer)
  }, [result])
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult(copy.copied)
    } catch {
      setResult(copy.copyManual)
    }
  }
  return <Button variant="ghost" size="sm" onClick={handleCopy}><Copy size={16} />{result || label || copy.copy}</Button>
}

export function Inspector({ data, locale, close }: { data?: Inspection; locale: Locale; close: () => void }) {
  const copy = playgroundCopy[locale]
  return <Drawer side="right" open={!!data} onOpenChange={open => {
    if (!open) close()
  }}>
    <DrawerPopup closeLabel={copy.close} className="w-[min(42rem,calc(100vw-1rem))] gap-4">
      <DrawerTitle>{data?.title}</DrawerTitle>
      {data && (data.blogExport ? <AstraBlogExportPanel target={data.blogExport} locale={locale} /> : <>
        <div className="min-h-0 flex-1 overflow-auto">
          {data.messages ? data.messages.map(({ role, content }, i) =>
            <section key={i}><Badge>{role}</Badge><pre className="my-3">{content}</pre></section>
          ) : <pre>{data.content}</pre>}
        </div>
        <div>
          <CopyButton
            text={data.content}
            locale={locale}
            label={data.messages ? copy.copyMessagesJson : copy.copy}
          />
        </div>
      </>)}
    </DrawerPopup>
  </Drawer>
}
