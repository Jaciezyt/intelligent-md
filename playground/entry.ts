export {}
const query = new URLSearchParams(location.search)
if (query.has('element')) {
  void import('./element/main.ts')
} else if (query.has('antd')) {
  void import('./antd/main.tsx')
} else if (query.has('nuxt-ui')) {
  void import('./nuxt-ui/main.ts')
} else if (query.has('charts')) {
  void import('./charts/main.ts')
} else if (query.has('docs')) {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('docs'))
} else if (query.has('astra') || query.has('chat')) {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('astra'))
} else {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('site'))
}
