if (new URLSearchParams(location.search).has('maps')) {
  document.querySelector('main')!.replaceChildren()
  void import('./maps.ts')
}
else void import('./main.ts')
