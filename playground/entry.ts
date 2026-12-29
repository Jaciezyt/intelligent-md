export {}
const query = new URLSearchParams(location.search)
if (query.has('element')) {
  void import('./element/main.ts')
} else if (query.has('reka')) {
  void import('./reka/main.ts')
} else if (query.has('docs')) {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('docs'))
} else if (query.has('astra') || query.has('chat')) {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('astra'))
} else {
  void import('./shared/spa-shell.tsx').then(mod => mod.startSpa('site'))
}
