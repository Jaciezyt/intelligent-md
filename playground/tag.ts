import { kebab } from '@intelligent-md/core'

// Serialize the playground's static fixtures in either supported format.
export function createTag(format: 'mdx' | 'mdc') {
  const mdx = format === 'mdx'
  return function tag(name: string, props: Record<string, unknown>, body?: string) {
    const attrs = Object.entries(props).map(([key, value]) => {
      const json = JSON.stringify(value)
      if (typeof value === 'string') return key + '=' + json
      return mdx ? key + '={' + json + '}' : ':' + key + "='" + json + "'"
    }).join(' ')
    if (!mdx) {
      const content = body ? body.replace(/^::/gm, ':::') + '\n' : ''
      return '::' + kebab(name) + '{' + attrs + '}\n' + content + '::'
    }
    return '<' + name + (attrs ? ' ' + attrs : '') + (body ? '>\n' + body + '\n</' + name + '>' : ' />')
  }
}
