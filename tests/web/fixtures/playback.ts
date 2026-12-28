import mdx from '../../../docs/examples/hangzhou.mdx?raw'
import mdc from '../../../docs/examples/hangzhou.mdc?raw'
import examples from '../../../docs/examples/recovery.json?raw'

const samples: { id: string; mdx: string | string[]; mdc: string | string[] }[] = JSON.parse(examples)
export type Format = 'mdx' | 'mdc'
export function playback(format: Format, sample: string, strategy: string) {
  const tour = format === 'mdx' ? mdx : mdc
  const split = tour.indexOf(format === 'mdx' ? '<Map' : '::map')
  const half = tour.indexOf('杭州', split) + 1
  const buttonStart = tour.indexOf(format === 'mdx' ? '<Button' : '::button')
  const bounds = { southWest: { lat: 30, lng: 120 }, northEast: { lat: 31, lng: 121 } }
  function button(action: string, args: object, label: string) {
    const json = JSON.stringify(args)
    return format === 'mdx' ? '<Button action="' + action + '" args={' + json + '}>\n' + label + '\n</Button>'
      : '::button{action="' + action + '" :args=\'' + json + '\'}\n' + label + '\n::'
  }
  const extra = [
    button('travel-map.typo', {}, '错误动作'), '### 下午行程', '沿湖散步。',
    button('travel-map.flyTo', { place: '杭州' }, '返回杭州'), button('travel-map.fitBounds', bounds, '上午范围'),
    format === 'mdx' ? '<Map id="afternoon" bind="second" />' : '::map{id="afternoon" bind="second"}\n::',
    button('afternoon.flyTo', { place: '西湖' }, '下午西湖'), button('afternoon.fitBounds', bounds, '下午范围')
  ].join('\n\n')
  const data = samples.find(s => s.id === sample)?.[format] ?? tour + '\n' + extra
  const source = Array.isArray(data) ? data.join('') : data
  let chunks = [source]
  if (strategy === 'preset') {
    if (sample === 'tour') chunks = [tour.slice(0, split), tour.slice(split, half), tour.slice(half, buttonStart), tour.slice(buttonStart) + '\n', extra]
    else chunks = Array.isArray(data) ? data : source.split(/(?<=\n\n)/)
  }
  if (strategy === 'character') chunks = [...source]
  if (strategy === 'seeded') {
    chunks = []
    let seed = 42
    let cursor = 0
    while (cursor < source.length) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const size = 1 + seed % 31
      chunks.push(source.slice(cursor, cursor + size))
      cursor += size
    }
  }
  return { chunks, source }
}
