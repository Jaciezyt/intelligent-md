import { useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, Label, Segmented } from '@astrafoundry/design/ui'
import { Copy } from '@astrafoundry/icons/copy'
import { AstraCodeBlock } from '@intelligent-md/preset-astra/code-block'
import { blogIntegrationSnippet, downloadTextFile, exportForBlog, type BlogExportTarget } from '../shared/export.ts'

const zhCodeLabels = {
  writing: '编写中',
  ready: '就绪',
  copy: '复制代码',
  copied: '已复制'
}

export function AstraBlogExportPanel({ target }: { target: BlogExportTarget }) {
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
  }), [target, format, mode, includeFrontmatter, mdcProps])

  const activeText = tab === 'file' ? result.content : blogIntegrationSnippet(format, mode)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeText)
      setCopied('已复制')
    } catch {
      setCopied('请手动复制')
    }
  }

  return <div className="flex min-h-0 flex-1 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Segmented label="导出格式" value={format} onValueChange={v => setFormat(v === 'mdc' ? 'mdc' : 'mdx')}
        options={[{ value: 'mdx', label: 'MDX' }, { value: 'mdc', label: 'MDC' }]} />
      <Segmented label="导出模式" value={mode} onValueChange={v => setMode(v === 'interactive' ? 'interactive' : 'static')}
        options={[{ value: 'static', label: '静态零依赖' }, { value: 'interactive', label: '交互适配' }]} />
      {format === 'mdc' && <Segmented label="MDC 属性" value={mdcProps} onValueChange={v => setMdcProps(v === 'yaml' ? 'yaml' : 'auto')}
        options={[{ value: 'auto', label: '自动' }, { value: 'yaml', label: 'YAML' }]} />}
      <Label className="flex items-center gap-2 text-sm">
        <Checkbox checked={includeFrontmatter} onCheckedChange={checked => setIncludeFrontmatter(Boolean(checked))} />
        <span>Frontmatter</span>
      </Label>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Segmented label="查看内容" value={tab} onValueChange={v => setTab(v === 'usage' ? 'usage' : 'file')}
        options={[{ value: 'file', label: `导出文件 (${result.filename})` }, { value: 'usage', label: '博客端接入代码' }]} />
    </div>
    <div className="min-h-0 flex-1 overflow-auto">
      <AstraCodeBlock
        code={activeText}
        lang={tab === 'file' ? format : 'tsx'}
        filename={tab === 'file' ? result.filename : 'blog.tsx'}
        labels={zhCodeLabels}
        wrap={true}
        maxHeight={560}
      />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={handleCopy}>
        <Copy size={15} />{copied || (tab === 'file' ? '复制博客源码' : '复制接入代码')}
      </Button>
      {tab === 'file' && <Button variant="ghost" size="sm" onClick={() => downloadTextFile(result.filename, result.content)}>
        下载 {result.filename}
      </Button>}
    </div>
  </div>
}
