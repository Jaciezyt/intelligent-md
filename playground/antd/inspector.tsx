import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, Drawer, Input, Modal, Segmented, Space, Switch, Tag, Typography } from 'antd'
import { clearByok, getByokPresets, saveByok, validateByok, type ByokConfig } from '../shared/byok.ts'
import { blogIntegrationSnippet, downloadTextFile, exportForBlog, type BlogExportTarget } from '../shared/export.ts'
import type { Locale } from '../shared/i18n.ts'
import { playgroundCopy } from '../shared/playground-i18n.ts'
import type { PromptMessage } from '../shared/stream.ts'

export type AntdInspectorPanel = {
  title: string
  content?: string
  messages?: PromptMessage[]
  blogExport?: BlogExportTarget
}

function AntdExportView({ target, locale }: { target: BlogExportTarget; locale: Locale }) {
  const copy = playgroundCopy[locale]
  const exp = copy.vueExport
  const [format, setFormat] = useState<'mdx' | 'mdc'>(target.format)
  const [mode, setMode] = useState<'static' | 'interactive'>('static')
  const [mdcProps, setMdcProps] = useState<'auto' | 'yaml'>('auto')
  const [includeFrontmatter, setIncludeFrontmatter] = useState(true)
  const [tab, setTab] = useState<'file' | 'usage'>('file')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    setFormat(target.format)
    setTab('file')
  }, [target])

  const exported = useMemo(
    () => exportForBlog(target, { format, mode, includeFrontmatter, mdcProps }, locale),
    [target, format, mode, includeFrontmatter, mdcProps, locale]
  )
  const snippet = useMemo(() => blogIntegrationSnippet(format, mode, locale), [format, mode, locale])
  const activeText = tab === 'file' ? exported.content : snippet

  async function copyActive() {
    try {
      await navigator.clipboard.writeText(activeText)
      setCopied(copy.copied)
      setTimeout(() => setCopied(''), 1600)
    } catch {
      setCopied(copy.copyManual)
    }
  }

  return <div className="antd-export">
    <Space wrap size="middle">
      <Segmented
        aria-label={exp.formatAria}
        value={format}
        options={[{ label: 'MDX', value: 'mdx' }, { label: 'MDC', value: 'mdc' }]}
        onChange={v => setFormat(v as 'mdx' | 'mdc')}
      />
      <Segmented
        aria-label={exp.modeAria}
        value={mode}
        options={[{ label: exp.modeStatic, value: 'static' }, { label: exp.modeInteractive, value: 'interactive' }]}
        onChange={v => setMode(v as 'static' | 'interactive')}
      />
      {format === 'mdc' && <Segmented
        aria-label={exp.mdcPropsAria}
        value={mdcProps}
        options={[{ label: exp.mdcAuto, value: 'auto' }, { label: exp.mdcYaml, value: 'yaml' }]}
        onChange={v => setMdcProps(v as 'auto' | 'yaml')}
      />}
      <Checkbox checked={includeFrontmatter} onChange={e => setIncludeFrontmatter(e.target.checked)}>
        Frontmatter
      </Checkbox>
    </Space>

    <Segmented
      value={tab}
      options={[
        { label: exp.tabFile(exported.filename), value: 'file' },
        { label: exp.tabUsage, value: 'usage' }
      ]}
      onChange={v => setTab(v as 'file' | 'usage')}
    />

    <pre className="antd-code">{activeText}</pre>

    <Space wrap>
      <Button type="primary" onClick={() => void copyActive()}>
        {copied || (tab === 'file' ? exp.copyFile : exp.copyUsage)}
      </Button>
      <Button onClick={() => downloadTextFile(exported.filename, exported.content)}>
        {exp.download(exported.filename)}
      </Button>
    </Space>
  </div>
}

export function AntdInspector({
  panel,
  locale,
  onClose
}: {
  panel: AntdInspectorPanel | null
  locale: Locale
  onClose: () => void
}) {
  const copy = playgroundCopy[locale]
  const [copied, setCopied] = useState('')
  const raw = panel?.messages ? JSON.stringify(panel.messages, null, 2) : (panel?.content ?? '')

  async function copyRaw() {
    try {
      await navigator.clipboard.writeText(raw)
      setCopied(copy.copied)
      setTimeout(() => setCopied(''), 1600)
    } catch {
      setCopied(copy.copyManual)
    }
  }

  return <Drawer
    open={!!panel}
    title={panel?.title}
    size="large"
    onClose={onClose}
    destroyOnHidden
    extra={!panel?.blogExport && raw ? (
      <Button size="small" onClick={() => void copyRaw()}>
        {copied || (panel?.messages ? copy.copyMessagesJson : copy.copy)}
      </Button>
    ) : null}
  >
    {panel?.blogExport
      ? <AntdExportView target={panel.blogExport} locale={locale} />
      : panel?.messages
        ? <div className="antd-messages">
          {panel.messages.map((msg, idx) => (
            <div key={idx} className="antd-message-item">
              <Tag>{msg.role}</Tag>
              <pre className="antd-code">{msg.content}</pre>
            </div>
          ))}
        </div>
        : <pre className="antd-code">{raw}</pre>}
  </Drawer>
}

export function AntdByokForm({
  locale,
  initial,
  inline,
  onSaved,
  onCleared
}: {
  locale: Locale
  initial: ByokConfig | null
  inline?: boolean
  onSaved: (config: ByokConfig) => void
  onCleared: () => void
}) {
  const copy = playgroundCopy[locale]
  const presets = getByokPresets(locale)
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? presets[0].baseUrl)
  const [model, setModel] = useState(initial?.model ?? presets[0].model)
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? '')
  const [persist, setPersist] = useState(initial?.persist ?? false)
  const [error, setError] = useState('')

  function submit() {
    const draft: ByokConfig = { baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim(), persist }
    const msg = validateByok(draft, locale)
    if (msg) {
      setError(msg)
      return
    }
    setError('')
    onSaved(saveByok(draft))
  }

  return <div className="antd-byok-form">
    {inline && <div>
      <Typography.Title level={5} style={{ marginTop: 0 }}>{copy.byokInlineTitle}</Typography.Title>
      <Typography.Paragraph type="secondary">{copy.byokInlineDesc}</Typography.Paragraph>
    </div>}
    <Space wrap size="small">
      {presets.map(preset => (
        <Button key={preset.label} size="small" onClick={() => {
          setBaseUrl(preset.baseUrl)
          setModel(preset.model)
          setError('')
        }}>{preset.label}</Button>
      ))}
    </Space>
    <label className="antd-field-label">
      <span>{copy.byokUrlLabel}</span>
      <Input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} />
    </label>
    <label className="antd-field-label">
      <span>{copy.byokModelLabel}</span>
      <Input value={model} onChange={e => setModel(e.target.value)} />
    </label>
    <label className="antd-field-label">
      <span>{copy.byokKeyLabel}</span>
      <Input.Password value={apiKey} onChange={e => setApiKey(e.target.value)} />
    </label>
    <label className="antd-switch-line">
      <Switch checked={persist} onChange={setPersist} size="small" />
      <span>{copy.byokPersist}</span>
    </label>
    {error && <Alert type="error" title={error} showIcon />}
    <Typography.Text type="secondary" className="antd-byok-hint">{copy.byokSecurity}</Typography.Text>
    <Space>
      <Button type="primary" onClick={submit}>{copy.byokSave}</Button>
      {initial && <Button onClick={() => {
        clearByok()
        onCleared()
      }}>{copy.byokClear}</Button>}
    </Space>
  </div>
}

export function AntdByokModal({
  open,
  locale,
  initial,
  onClose,
  onSaved,
  onCleared
}: {
  open: boolean
  locale: Locale
  initial: ByokConfig | null
  onClose: () => void
  onSaved: (config: ByokConfig) => void
  onCleared: () => void
}) {
  const copy = playgroundCopy[locale]
  return <Modal open={open} title={copy.byokDialogTitle} footer={null} onCancel={onClose} destroyOnHidden>
    <AntdByokForm
      locale={locale}
      initial={initial}
      onSaved={cfg => {
        onSaved(cfg)
        onClose()
      }}
      onCleared={() => {
        onCleared()
        onClose()
      }}
    />
  </Modal>
}
