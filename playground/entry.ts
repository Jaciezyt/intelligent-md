const query = new URLSearchParams(location.search)
if (query.has('minimal') || query.has('maps')) {
  document.querySelector('main')!.replaceChildren()
  if (query.has('minimal')) void import('./minimal.ts')
  else void import('./maps.ts')
} else void import('./main.ts')
