import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'
import { chatMiddleware } from './shared/server.ts'

export default defineConfig(({ mode }) => ({
  esbuild: { jsx: 'automatic' },
  resolve: {
    dedupe: ['@nuxt/ui', 'vue', 'react', 'react-dom']
  },
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        // This playground is entirely client-side. React libraries mark client modules for SSR bundlers.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('"use client"') && warning.id?.includes('/node_modules/')) return
        warn(warning)
      },
      output: {
        // Leave shared CommonJS helpers outside React so Vue pages never preload it.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
        }
      }
    }
  },
  // Nuxt UI includes the Tailwind v4 Vite plugin. Keep component imports explicit.
  plugins: [vue(), ui({ router: false, dts: false, autoImport: false, components: false, colorMode: false }), {
    name: 'og-site-url',
    transformIndexHtml(html) {
      const origin = (process.env.SITE_URL || process.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '')
      if (!origin) return html
      return html
        .replaceAll('content="/og-image.png"', `content="${origin}/og-image.png"`)
        .replace('<meta property="og:type" content="website">', `<meta property="og:type" content="website">\n    <meta property="og:url" content="${origin}/">`)
    }
  }, {
    name: 'local-chat-completions',
    apply: 'serve',
    async configureServer(server) {
      if (mode === 'no-proxy') {
        server.middlewares.use('/api/chat', chatMiddleware({}))
        return
      }
      if (mode === 'chat-fixture') {
        const { startFixture } = await import('./shared/fixture.ts')
        const fixture = await startFixture()
        server.httpServer?.once('close', fixture.close)
        server.middlewares.use('/api/chat', chatMiddleware(fixture.config))
        return
      }
      const env = loadEnv(mode, resolve(server.config.root, '..'), 'OPENAI_')
      server.middlewares.use('/api/chat', chatMiddleware(env))
    }
  }]
}))
