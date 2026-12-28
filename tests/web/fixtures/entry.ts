export {}
const query = new URLSearchParams(location.search)
if (query.has('maps')) void import('./maps.ts')
else void import('./keyboard.ts')
