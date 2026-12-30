import type { Session } from '@intelligent-md/runtime'
import type { Locale } from './i18n.ts'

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

export function exportForBlog(
  target: BlogExportTarget,
  config: BlogExportConfig,
  locale: Locale = 'zh'
): { content: string; filename: string } {
  const existing = target.session.getSnapshot().tree.frontmatter
  const fallbackTitle = locale === 'en' ? 'intelligent-md export demo' : 'intelligent-md 导出演示'
  const title = target.title?.trim() || fallbackTitle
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

export function blogIntegrationSnippet(format: 'mdx' | 'mdc', mode: 'static' | 'interactive', locale: Locale = 'zh'): string {
  if (locale === 'en') {
    if (format === 'mdx') {
      if (mode === 'static') {
        return `// Next.js / Astro / Fumadocs / Docusaurus (zero-runtime static portability)
// Drop the exported post.mdx into your blog content directory and pass only the components used:
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/react/blog'
import Post from './posts/post.mdx'

export default function Page() {
  return <Post components={{ Stack, Row, Grid, Box, Spacer, Divider }} />
}`
      }
      return `// Next.js / Astro / Fumadocs (blog's native MDX compiler + interactive bind/action)
import { createMDXBlog } from '@intelligent-md/react/blog'
import Post from './posts/post.mdx'
import { Card, Slider, Button } from './components/ui'

const blog = createMDXBlog({
  components: { Card, Slider, Button: { component: Button, events: { press: 'onClick' } } },
  markdown: { hr: 'Divider', img: 'Image' } // route native --- / ![]() to bound components
})

export default function Page() {
  return (
    <blog.Provider>
      <Post components={blog.components} />
    </blog.Provider>
  )
}`
    }
    if (mode === 'static') {
      return `<!-- Nuxt Content / @nuxtjs/mdc (zero-runtime static portability) -->
<!-- Drop the exported post.mdc into content/ and render with <ContentRenderer> -->
<script setup lang="ts">
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/vue/blog'
</script>`
    }
    return `// Nuxt Content / @nuxtjs/mdc (interactive bind/action + Prose* native routing)
import { createMDCBlog } from '@intelligent-md/vue/blog'
import Card from '~/components/Card.vue'
import Slider from '~/components/Slider.vue'
import Button from '~/components/Button.vue'

export const mdcBlog = createMDCBlog({
  components: { Card, Slider, Button },
  markdown: { hr: 'Divider', img: 'Image' } // auto-generates ProseHr / ProseImg / ProseTable
})

// Register once in a Nuxt plugin: nuxtApp.vueApp.use(mdcBlog.plugin)
// Wrap the post body: <IntelligentMDBlogProvider><ContentRenderer :value="doc" /></IntelligentMDBlogProvider>`
  }
  if (format === 'mdx') {
    if (mode === 'static') {
      return `// Next.js / Astro / Fumadocs / Docusaurus（零运行时静态移植）
// 直接把导出的 post.mdx 放入博客文章目录，只传页面用到的组件即可：
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/react/blog'
import Post from './posts/post.mdx'

export default function Page() {
  return <Post components={{ Stack, Row, Grid, Box, Spacer, Divider }} />
}`
    }
    return `// Next.js / Astro / Fumadocs（博客自带 MDX 编译器 + 保留 bind/action 交互）
import { createMDXBlog } from '@intelligent-md/react/blog'
import Post from './posts/post.mdx'
import { Card, Slider, Button } from './components/ui'

const blog = createMDXBlog({
  components: { Card, Slider, Button: { component: Button, events: { press: 'onClick' } } },
  markdown: { hr: 'Divider', img: 'Image' } // 原生 --- / ![]() 直通已绑定组件
})

export default function Page() {
  return (
    <blog.Provider>
      <Post components={blog.components} />
    </blog.Provider>
  )
}`
  }
  if (mode === 'static') {
    return `<!-- Nuxt Content / @nuxtjs/mdc（零运行时静态移植） -->
<!-- 直接把导出的 post.mdc 放入 content/ 目录即可由 <ContentRenderer> 渲染 -->
<script setup lang="ts">
import { Stack, Row, Grid, Box, Spacer, Divider } from '@intelligent-md/vue/blog'
</script>`
  }
  return `// Nuxt Content / @nuxtjs/mdc（保留 bind/action 交互与 Prose* 原生路由）
import { createMDCBlog } from '@intelligent-md/vue/blog'
import Card from '~/components/Card.vue'
import Slider from '~/components/Slider.vue'
import Button from '~/components/Button.vue'

export const mdcBlog = createMDCBlog({
  components: { Card, Slider, Button },
  markdown: { hr: 'Divider', img: 'Image' } // 自动生成 ProseHr / ProseImg / ProseTable
})

// nuxt plugin 中一键注册：nuxtApp.vueApp.use(mdcBlog.plugin)
// 文章外层包裹：<IntelligentMDBlogProvider><ContentRenderer :value="doc" /></IntelligentMDBlogProvider>`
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
