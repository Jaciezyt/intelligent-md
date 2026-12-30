import { useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, Label, Segmented } from '@astrafoundry/design/ui'
import { Copy } from '@astrafoundry/icons/copy'
import { AstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { blogIntegrationSnippet, downloadTextFile, exportForBlog, type BlogExportTarget } from '../shared/export.ts'
import type { Locale } from '../shared/i18n.ts'

const panelCopy = {
  zh: {
    codeLabels: { writing: '编写中', ready: '就绪', copy: '复制代码', copied: '已复制' },
    copied: '已复制',
    copyFailed: '请手动复制',
    formatLabel: '导出格式',
    modeLabel: '导出模式',
    modeStatic: '静态零依赖',
    modeInteractive: '交互适配',
    mdcPropsLabel: 'MDC 属性',
    mdcAuto: '自动',
    tabLabel: '查看内容',
    tabFile: (filename: string) => `导出文件 (${filename})`,
    tabUsage: '博客端接入代码',
    copyFile: '复制博客源码',
    copyUsage: '复制接入代码',
    download: (filename: string) => `下载 ${filename}`
  },
  en: {
    codeLabels: { writing: 'Writing', ready: 'Ready', copy: 'Copy code', copied: 'Copied' },
    copied: 'Copied',
    copyFailed: 'Copy manually',
    formatLabel: 'Export format',
    modeLabel: 'Export mode',
    modeStatic: 'Zero-runtime static',
    modeInteractive: 'Interactive adapter',
    mdcPropsLabel: 'MDC props',
    mdcAuto: 'Auto',
    tabLabel: 'View content',
    tabFile: (filename: string) => `Exported file (${filename})`,
    tabUsage: 'Blog integration snippet',
    copyFile: 'Copy blog source',
    copyUsage: 'Copy integration snippet',
    download: (filename: string) => `Download ${filename}`
  }
} as const

export function AstraBlogExportPanel({ target, locale = 'zh' }: { target: BlogExportTarget; locale?: Locale }) {
  const copy = panelCopy[locale]
  const [format, setFormat] = useState<'mdx' | 'mdc'>(target.format)
  const [mode, setMode] = useState<'static' | 'interactive'>('static')
  const [includeFrontmatter, setIncludeFrontmatter] = useState(true)
  const [mdcProps, setMdcProps] = useState<'auto' | 'yaml'>('auto')
  const [tab, setTab] = useState<'file' | 'usage'>('file')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    setFormat(target.format)
    setTab('file')
  }, [target])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(''), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const result = useMemo(() => exportForBlog(target, {
    format,
    mode,
    includeFrontmatter,
    mdcProps
  }, locale), [target, format, mode, includeFrontmatter, mdcProps, locale])

  const activeText = tab === 'file' ? result.content : blogIntegrationSnippet(format, mode, locale)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeText)
      setCopied(copy.copied)
    } catch {
      setCopied(copy.copyFailed)
    }
  }

  return <div className="flex min-h-0 flex-1 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Segmented label={copy.formatLabel} value={format} onValueChange={v => setFormat(v === 'mdc' ? 'mdc' : 'mdx')}
        options={[{ value: 'mdx', label: 'MDX' }, { value: 'mdc', label: 'MDC' }]} />
      <Segmented label={copy.modeLabel} value={mode} onValueChange={v => setMode(v === 'interactive' ? 'interactive' : 'static')}
        options={[{ value: 'static', label: copy.modeStatic }, { value: 'interactive', label: copy.modeInteractive }]} />
      {format === 'mdc' && <Segmented label={copy.mdcPropsLabel} value={mdcProps} onValueChange={v => setMdcProps(v === 'yaml' ? 'yaml' : 'auto')}
        options={[{ value: 'auto', label: copy.mdcAuto }, { value: 'yaml', label: 'YAML' }]} />}
      <Label className="flex items-center gap-2 text-sm">
        <Checkbox checked={includeFrontmatter} onCheckedChange={checked => setIncludeFrontmatter(Boolean(checked))} />
        <span>Frontmatter</span>
      </Label>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Segmented label={copy.tabLabel} value={tab} onValueChange={v => setTab(v === 'usage' ? 'usage' : 'file')}
        options={[{ value: 'file', label: copy.tabFile(result.filename) }, { value: 'usage', label: copy.tabUsage }]} />
    </div>
    <div className="min-h-0 flex-1 overflow-auto">
      <AstraCodeBlock
        code={activeText}
        lang={tab === 'file' ? format : 'tsx'}
        filename={tab === 'file' ? result.filename : 'blog.tsx'}
        labels={copy.codeLabels}
        wrap={true}
        maxHeight={560}
      />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={handleCopy}>
        <Copy size={15} />{copied || (tab === 'file' ? copy.copyFile : copy.copyUsage)}
      </Button>
      {tab === 'file' && <Button variant="ghost" size="sm" onClick={() => downloadTextFile(result.filename, result.content)}>
        {copy.download(result.filename)}
      </Button>}
    </div>
  </div>
}
