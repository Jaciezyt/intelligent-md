import { useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  Card,
  CardDescription,
  CardTitle,
  Dialog,
  DialogFooter,
  DialogPopup,
  DialogTitle,
  Input,
  Label,
  Switch
} from '@astrafoundry/design/ui'
import { getByokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'

type Props = {
  initial: ByokConfig | null
  locale?: Locale
  inline?: boolean
  onSave: (config: ByokConfig) => void
  onClear?: () => void
}

export function AstraByokForm({ initial, locale = 'zh', inline, onSave, onClear }: Props) {
  const copy = playgroundCopy[locale]
  const presets = getByokPresets(locale)
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? 'https://api.openai.com/v1')
  const [model, setModel] = useState(initial?.model ?? 'gpt-4o-mini')
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? '')
  const [persist, setPersist] = useState(initial?.persist ?? false)
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const next: ByokConfig = { baseUrl, model, apiKey, persist }
    const problem = validateByok(next, locale)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    onSave(next)
  }

  const content = <form className="flex flex-col gap-4" onSubmit={submit}>
    <div className="flex flex-wrap gap-2">
      {presets.map(preset => (
        <Button
          key={preset.label}
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            setBaseUrl(preset.baseUrl)
            setModel(preset.model)
            setError('')
          }}
        >
          {preset.label}
        </Button>
      ))}
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor="byok-url">{copy.byokUrlLabel}</Label>
      <Input id="byok-url" type="url" placeholder="https://api.openai.com/v1" value={baseUrl}
        onChange={e => setBaseUrl(e.target.value)} />
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor="byok-model">{copy.byokModelLabel}</Label>
      <Input id="byok-model" placeholder="gpt-4o-mini" value={model}
        onChange={e => setModel(e.target.value)} />
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor="byok-key">{copy.byokKeyLabel}</Label>
      <Input id="byok-key" type="password" autoComplete="off" placeholder="sk-..." value={apiKey}
        onChange={e => setApiKey(e.target.value)} />
    </div>

    <Label className="text-sm text-muted-foreground">
      <Switch checked={persist} onCheckedChange={setPersist} />
      {copy.byokPersist}
    </Label>

    {error && <Alert tone="danger">{error}</Alert>}

    <DialogFooter className="pt-2">
      {initial && onClear && <Button type="button" variant="ghost" onClick={onClear}>{copy.byokClear}</Button>}
      <Button type="submit">{copy.byokSave}</Button>
    </DialogFooter>

    <small className="text-muted-foreground">{copy.byokSecurity}</small>
  </form>

  if (!inline) return content
  return <div className="mx-auto my-4 w-full max-w-xl">
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <CardTitle>{copy.byokInlineTitle}</CardTitle>
        <CardDescription className="mt-1">{copy.byokInlineDesc}</CardDescription>
      </div>
      {content}
    </Card>
  </div>
}

export function AstraByokDialog({ open, onOpenChange, initial, locale = 'zh', onSave, onClear }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initial: ByokConfig | null
  locale?: Locale
  onSave: (config: ByokConfig) => void
  onClear: () => void
}) {
  const copy = playgroundCopy[locale]
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogPopup closeLabel={copy.close} size="md" className="gap-4">
      <DialogTitle>{copy.byokDialogTitle}</DialogTitle>
      <AstraByokForm
        initial={initial}
        locale={locale}
        onSave={config => {
          onSave(config)
          onOpenChange(false)
        }}
        onClear={() => {
          onClear()
          onOpenChange(false)
        }}
      />
    </DialogPopup>
  </Dialog>
}
