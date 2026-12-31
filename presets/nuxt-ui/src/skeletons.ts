import { defineComponent, h } from 'vue'

export type NuxtUISkeletonLabels = {
  alert: string
  progress: string
  slider: string
  rate: string
  input: string
  switch: string
  checkbox: string
  button: string
}

export const defaultNuxtUISkeletonLabels: NuxtUISkeletonLabels = {
  alert: 'Loading alert',
  progress: 'Loading progress',
  slider: 'Loading slider',
  rate: 'Loading rating',
  input: 'Loading input',
  switch: 'Loading switch',
  checkbox: 'Loading checkbox',
  button: 'Loading button'
}

const bar = (className: string, style?: Record<string, string>) =>
  h('span', { class: 'imd-nuxt-skel ' + className, style, 'aria-hidden': 'true' })

const boxSkeleton = (name: string, className: string, label: string) => defineComponent({
  name,
  inheritAttrs: false,
  setup: () => () => h('div', { class: className, role: 'status', 'aria-busy': 'true', 'aria-label': label })
})

export function createNuxtUISkeletons(partial?: Partial<NuxtUISkeletonLabels>) {
  const labels = { ...defaultNuxtUISkeletonLabels, ...partial }

  const NuxtAlertSkeleton = boxSkeleton('NuxtAlertSkeleton', 'imd-nuxt-skel imd-nuxt-skel-alert', labels.alert)
  const NuxtButtonSkeleton = boxSkeleton('NuxtButtonSkeleton', 'imd-nuxt-skel imd-nuxt-skel-button', labels.button)

  const NuxtProgressSkeleton = defineComponent({
    name: 'NuxtProgressSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-nuxt-skel-stack', role: 'status', 'aria-busy': 'true', 'aria-label': labels.progress }, [
      bar('imd-nuxt-skel-text', { width: '7em' }),
      bar('imd-nuxt-skel-track')
    ])
  })

  const NuxtSliderSkeleton = defineComponent({
    name: 'NuxtSliderSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-nuxt-skel-stack', role: 'status', 'aria-busy': 'true', 'aria-label': labels.slider }, [
      bar('imd-nuxt-skel-text', { width: '7em' }),
      bar('imd-nuxt-skel-track')
    ])
  })

  const NuxtRateSkeleton = defineComponent({
    name: 'NuxtRateSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-nuxt-skel-row imd-nuxt-skel-rate', role: 'status', 'aria-busy': 'true', 'aria-label': labels.rate },
      Array.from({ length: 5 }, () => bar('imd-nuxt-skel-star')))
  })

  const NuxtInputSkeleton = defineComponent({
    name: 'NuxtInputSkeleton',
    inheritAttrs: false,
    props: { multiline: Boolean },
    setup: props => () => h('div', {
      class: ['imd-nuxt-skel', props.multiline ? 'imd-nuxt-skel-textarea' : 'imd-nuxt-skel-input'],
      role: 'status',
      'aria-busy': 'true',
      'aria-label': labels.input
    })
  })

  const NuxtSwitchSkeleton = defineComponent({
    name: 'NuxtSwitchSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-nuxt-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.switch }, [
      bar('imd-nuxt-skel-toggle'),
      bar('imd-nuxt-skel-text', { width: '6em' })
    ])
  })

  const NuxtCheckboxSkeleton = defineComponent({
    name: 'NuxtCheckboxSkeleton',
    inheritAttrs: false,
    setup: () => () => h('div', { class: 'imd-nuxt-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.checkbox }, [
      bar('imd-nuxt-skel-box'),
      bar('imd-nuxt-skel-text', { width: '8em' })
    ])
  })

  return {
    NuxtAlertSkeleton,
    NuxtProgressSkeleton,
    NuxtSliderSkeleton,
    NuxtRateSkeleton,
    NuxtInputSkeleton,
    NuxtSwitchSkeleton,
    NuxtCheckboxSkeleton,
    NuxtButtonSkeleton
  }
}

export type NuxtUISkeletonSet = ReturnType<typeof createNuxtUISkeletons>

export const defaultNuxtUISkeletons = createNuxtUISkeletons()
export const {
  NuxtAlertSkeleton,
  NuxtProgressSkeleton,
  NuxtSliderSkeleton,
  NuxtRateSkeleton,
  NuxtInputSkeleton,
  NuxtSwitchSkeleton,
  NuxtCheckboxSkeleton,
  NuxtButtonSkeleton
} = defaultNuxtUISkeletons
