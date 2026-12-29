import type { Session } from '@intelligent-md/runtime'

export type BlogExportTarget = {
  session: Session
  format: 'mdx' | 'mdc'
  title?: string
}

export type BlogExportConfig = {
  format: 'mdx' | 'mdc'
  mode: 'static' | 'interactive'
  includeFrontmatter: boolean
  mdcProps: 'auto' | 'yaml'
}

export function exportForBlog(target: BlogExportTarget, config: BlogExportConfig): { content: string; filename: string } {
  const existing = target.session.getSnapshot().tree.frontmatter
  const title = target.title?.trim() || 'intelligent-md 导出演示'
  const date = new Date().toISOString().slice(0, 10)
  const frontmatter = config.includeFrontmatter
    ? (existing ?? { title, date })
    : false
  const content = target.session.export({
    format: config.format,
    mode: config.mode,
    frontmatter,
    mdcProps: config.mdcProps
  })
  return {
    content,
    filename: `post.${config.format}`
  }
}

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
