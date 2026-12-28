export {}
const query = new URLSearchParams(location.search)
if (query.has('element') || (!query.has('astra') && !query.has('reka') && query.has('chat'))) {
  void import('./element/main.ts')
} else if (query.has('reka')) {
  void import('./reka/main.ts')
} else if (query.has('astra')) {
  void import('./astra/main.tsx')
} else {
  void import('./site/main.tsx')
}
