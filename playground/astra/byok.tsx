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
import { byokPresets, validateByok, type ByokConfig } from '../shared/byok.ts'

type Props = {
  initial: ByokConfig | null
  inline?: boolean
  onSave: (config: ByokConfig) => void
  onClear?: () => void
}

export function AstraByokForm({ initial, inline, onSave, onClear }: Props) {
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? 'https://api.openai.com/v1')
  const [model, setModel] = useState(initial?.model ?? 'gpt-4o-mini')
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? '')
  const [persist, setPersist] = useState(initial?.persist ?? false)
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const next: ByokConfig = { baseUrl, model, apiKey, persist }
    const problem = validateByok(next)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    onSave(next)
  }

  const content = <form className="flex flex-col gap-4" onSubmit={submit}>
    <div className="flex flex-wrap gap-2">
      {byokPresets.map(preset => (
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
      <Label htmlFor="byok-url">接口地址（Base URL）</Label>
      <Input id="byok-url" type="url" placeholder="https://api.openai.com/v1" value={baseUrl}
        onChange={e => setBaseUrl(e.target.value)} />
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor="byok-model">模型名称（Model）</Label>
      <Input id="byok-model" placeholder="gpt-4o-mini" value={model}
        onChange={e => setModel(e.target.value)} />
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor="byok-key">API Key（本机 Ollama 可留空）</Label>
      <Input id="byok-key" type="password" autoComplete="off" placeholder="sk-..." value={apiKey}
        onChange={e => setApiKey(e.target.value)} />
    </div>

    <Label className="text-sm text-muted-foreground">
      <Switch checked={persist} onCheckedChange={setPersist} />
      在当前标签页保留凭据（sessionStorage，关闭标签页自动清除）
    </Label>

    {error && <Alert tone="danger">{error}</Alert>}

    <DialogFooter className="pt-2">
      {initial && onClear && <Button type="button" variant="ghost" onClick={onClear}>清除凭据</Button>}
      <Button type="submit">保存并连接</Button>
    </DialogFooter>

    <small className="text-muted-foreground">
      安全提示：凭据仅在你的浏览器中用于直连目标接口，不经过任何第三方服务器。本地开发也可运行 pnpm dev:chat 或配置 .env.local。
    </small>
  </form>

  if (!inline) return content
  return <div className="mx-auto my-4 w-full max-w-xl">
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <CardTitle>连接 OpenAI 兼容模型</CardTitle>
        <CardDescription className="mt-1">
          当前未检测到本机代理。填写自己的模型凭据即可在浏览器直接流式对话。
        </CardDescription>
      </div>
      {content}
    </Card>
  </div>
}

export function AstraByokDialog({ open, onOpenChange, initial, onSave, onClear }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initial: ByokConfig | null
  onSave: (config: ByokConfig) => void
  onClear: () => void
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogPopup closeLabel="关闭" size="md" className="gap-4">
      <DialogTitle>模型凭据配置</DialogTitle>
      <AstraByokForm
        initial={initial}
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
