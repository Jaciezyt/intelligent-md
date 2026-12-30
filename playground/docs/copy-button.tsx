import { useEffect, useState } from 'react'
import { Button } from '@astrafoundry/design/ui'
import { Check } from '@astrafoundry/icons/check'
import { Copy } from '@astrafoundry/icons/copy'

export function CopyButton({
  text,
  label = '复制',
  copiedLabel = '已复制'
}: {
  text: string
  label?: string
  copiedLabel?: string
}) {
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
    {copied ? copiedLabel : label}
  </Button>
}
