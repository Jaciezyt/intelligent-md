import type { Format, Markup } from '../shared/topics.ts'
import { names, type ImageKey } from '../shared/media.ts'
import { createTag } from '../tag.ts'

export function elementMarkup(format: Format): Markup {
  const tag = createTag(format)
  const card = (title: string, body: string) => tag('Card', { title }, body)
  const row = (items: string[], mosaic = false) => tag('Row', { gutter: 16 }, items.map((item, i) =>
    tag('Col', { span: mosaic && i === 0 ? 24 : 12 }, item)).join('\n'))
  const photo = (key: ImageKey, group = [key]) => tag('Image', {
    src: key,
    alt: names[key],
    fit: 'cover',
    previewSrcList: group,
    initialIndex: group.indexOf(key)
  })

  return {
    stack: items => items.join('\n\n'),
    grid: row,
    card,
    interval: (a, b) => [
      tag('VChartMeanValue', { interval: [a, b], bind: 'interval' }),
      tag('ElRangeSlider', { bind: 'interval', rangeStartLabel: 'a', rangeEndLabel: 'b', min: 0, max: 8, step: 0.1 })
    ].join('\n'),
    flow: ({ steps, tone }) => tag('Timeline', {}, steps.map(({ title, detail, badge, tone: color }) => {
      const base = tone === 'red' ? 'danger' : 'primary'
      const itemTone = color === 'green' ? 'success' : base
      const label = badge ? badge + ' · ' + title : title
      return tag('TimelineItem', { tone: itemTone }, '**' + label + '**' + (detail ? '\n\n' + detail : ''))
    }).join('\n')),
    bars: ({ title, ...data }) => card(title, tag('VChartBar', { data })),
    metrics: ({ title, metrics, note, source }) => tag('Card', { title, footer: source + ' · ' + note },
      row(metrics.map(({ label, value, tone }) =>
        tag('Statistic', { title: label, value, precision: 1, suffix: ' 亿', ...(tone && { tone: 'danger' }) })))),
    gallery: ({ items, layout }) => {
      const group = items.map(item => item.image)
      return row(items.map(({ image, title, caption }) => [
        photo(image, group), '**' + title + '**', caption
      ].filter(Boolean).join('\n\n')), layout === 'mosaic')
    },
    badge: (label, body) => tag('Badge', { tone: 'success', round: true }, label) + '\n\n' + body,
    feature: ({ title, image, description, note, value }) => tag('Card', { title, footer: note },
      row([photo(image), description + '\n\n' + tag('Statistic', { value, suffix: ' USD' })])),
    quadratic: title => card(title, [
      tag('VChartQuadratic', { a: 1, bind: 'a' }),
      '**系数 $a$**',
      tag('Slider', { bind: 'a', label: 'a', min: -3, max: 3, step: 0.1, showInput: true })
    ].join('\n\n')),
    trig: title => card(title, tag('VChartTrig', {})),
    map: () => [
      tag('ElMapSlider', { bind: 'view', modelValue: { zoom: 12 }, ariaLabel: '地图缩放', showInput: true }),
      tag('VChartMap', { bind: 'view' }),
      tag('ElLocateButton', { type: 'primary', bind: 'view', value: 14 }, '定位西湖')
    ].join('\n')
  }
}
