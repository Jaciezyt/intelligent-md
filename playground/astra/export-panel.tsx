import { useEffect, useMemo, useState } from 'react'
import { Button, Segmented } from '@astrafoundry/design/ui'
import { Copy } from '@astrafoundry/icons/copy'
import { downloadTextFile, exportForBlog, type BlogExportTarget } from '../shared/export.ts'

export function AstraBlogExportPanel({ target }: { target: BlogExportTarget }) {
  const [format, setFormat] = useState<'mdx' | 'mdc'>(target.format)
  const [mode, setMode] = useState<'static' | 'interactive'>('static')
  const [includeFrontmatter, setIncludeFrontmatter] = useState(true)
  const [mdcProps, setMdcProps] = useState<'auto' | 'yaml'>('auto')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    setFormat(target.format)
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

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(result.content)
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
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={includeFrontmatter} onChange={e => setIncludeFrontmatter(e.target.checked)} />
        Frontmatter
      </label>
    </div>
    <div className="min-h-0 flex-1 overflow-auto">
      <pre>{result.content}</pre>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={handleCopy}><Copy size={15} />{copied || '复制博客源码'}</Button>
      <Button variant="ghost" size="sm" onClick={() => downloadTextFile(result.filename, result.content)}>
        下载 {result.filename}
      </Button>
    </div>
  </div>
}
