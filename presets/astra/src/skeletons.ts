import { createElement as h } from 'react'
import { Skeleton } from '@astrafoundry/design/ui'

export function AstraAlertSkeleton() {
  return h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-alert', 'aria-label': 'Loading alert' })
}

export function AstraSliderSkeleton() {
  return h('div', { className: 'imd-astra-skel-stack', 'aria-busy': 'true' },
    h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-line' }),
    h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-track' }))
}

export function AstraProgressSkeleton() {
  return h('div', { className: 'imd-astra-skel-stack', 'aria-busy': 'true' },
    h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-line' }),
    h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-track' }))
}

export function AstraFieldSkeleton({ multiline }: { multiline?: boolean }) {
  return h(Skeleton, {
    className: multiline ? 'imd-astra-skel imd-astra-skel-textarea' : 'imd-astra-skel imd-astra-skel-input',
    'aria-label': 'Loading input'
  })
}

export function AstraChoiceSkeleton() {
  return h(Skeleton, { className: 'imd-astra-skel imd-astra-skel-choice', 'aria-label': 'Loading control' })
}
