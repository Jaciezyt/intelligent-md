import { createElement as h } from 'react'
import { Button } from '@astrafoundry/design/ui'
import { presetFunctionPlot } from '@intelligent-md/function-plot/react'
import { presetAstra } from '@intelligent-md/preset-astra'
import { createIntelligentMD, type Registration } from '@intelligent-md/runtime'
import type { Locale } from '../shared/i18n.ts'
import { assets } from '../shared/media.ts'
import { zhAstraLabels, zhCodeLabels, zhPlotLabels } from '../shared/preset-labels.ts'

const number = { type: 'number', default: 0 } as const
const text = { type: 'string' } as const

// Playground-specific numeric target button for the reading-plan bind demo.
const demoButton: Registration = {
  component: Button,
  contract: {
    content: 'inline',
    props: {
      value: number,
      target: number,
      variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'secondary' }
    },
    model: { prop: 'value', event: 'change' },
    events: { change: number }
  },
  props: { value: 'data-current', target: 'value' },
  events: { change: 'onClick' },
  decode: { change: (event: { currentTarget: HTMLButtonElement }) => Number(event.currentTarget.value) }
}

type FallbackImageProps = {
  src: string
  alt?: string
  title?: string
  width?: number
  height?: number
  fit?: 'cover' | 'contain'
}

function FallbackImage({ src, alt = '', title, width, height, fit = 'contain' }: FallbackImageProps) {
  // eslint-disable-next-line no-control-regex -- Strip ASCII control chars before URL scheme check.
  const normalized = src.replace(/[\u0000-\u0020]/g, '')
  if (/^(?:javascript|vbscript):/i.test(normalized)) return null
  const coverFrame = fit === 'cover' && width === undefined && height === undefined
  return h('img', {
    src,
    alt,
    ...(title ? { title } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(coverFrame ? { className: 'astra-cover-image' } : {}),
    style: { objectFit: fit }
  })
}

// Playground-only native <img> fallback for explicit <Image> tags and local media keys.
const demoImage: Registration = {
  component: FallbackImage,
  preview: { partial: true, require: ['src'] },
  contract: {
    content: 'none',
    props: {
      src: { ...text, required: true },
      alt: text,
      title: text,
      width: { type: 'integer', min: 1 },
      height: { type: 'integer', min: 1 },
      fit: { type: 'enum', values: ['cover', 'contain'], default: 'contain' }
    }
  },
  encode: { src: (key: string) => assets[key]?.src ?? key }
}

export function createAstraRuntime(locale: Locale = 'zh') {
  const isZh = locale === 'zh'
  return createIntelligentMD({
    images: url => assets[url]?.src ?? true,
    presets: [
      presetAstra({
        optional: true,
        layouts: true,
        ...(isZh ? { labels: zhAstraLabels, codeBlock: { labels: zhCodeLabels } } : {})
      }),
      presetFunctionPlot(isZh ? { labels: zhPlotLabels } : {})
    ],
    components: {
      Image: demoImage,
      SetValueButton: demoButton
    }
  })
}

const runtimes: Partial<Record<Locale, ReturnType<typeof createAstraRuntime>>> = {}

export function getAstraRuntime(locale: Locale = 'zh') {
  let cached = runtimes[locale]
  if (!cached) {
    cached = createAstraRuntime(locale)
    runtimes[locale] = cached
  }
  return cached
}
