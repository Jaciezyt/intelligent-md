import { defineComponent, h } from 'vue'

export type ElementSkeletonLabels = {
  image: string
  alert: string
  statistic: string
  progress: string
  slider: string
  rate: string
  input: string
  switch: string
  checkbox: string
  button: string
}

export const defaultElementLabels: ElementSkeletonLabels = {
  image: 'Loading image',
  alert: 'Loading alert',
  statistic: 'Loading metric',
  progress: 'Loading progress',
  slider: 'Loading slider',
  rate: 'Loading rating',
  input: 'Loading input',
  switch: 'Loading switch',
  checkbox: 'Loading checkbox',
  button: 'Loading button'
}

const bar = (className: string, style?: Record<string, string>) =>
  h('span', { class: 'imd-el-skel ' + className, style, 'aria-hidden': 'true' })

const boxSkeleton = (name: string, className: string, label: string) => defineComponent({
  name,
  setup: () => () => h('div', { class: className, role: 'status', 'aria-busy': 'true', 'aria-label': label })
})

function buildDisplaySkeletons(labels: ElementSkeletonLabels) {
  const ImageSkeleton = boxSkeleton('ElementImageSkeleton', 'el-image imd-el-skel', labels.image)
  const AlertSkeleton = boxSkeleton('ElementAlertSkeleton', 'imd-el-skel imd-el-skel-alert', labels.alert)
  const ButtonSkeleton = boxSkeleton('ElementButtonSkeleton', 'imd-el-skel imd-el-skel-button', labels.button)

  const StatisticSkeleton = defineComponent({
    name: 'ElementStatisticSkeleton',
    props: { title: String },
    setup: p => () => h('div', { class: 'el-statistic', role: 'status', 'aria-busy': 'true', 'aria-label': labels.statistic }, [
      h('div', { class: 'el-statistic__head' }, [p.title || bar('imd-el-skel-text', { width: '5em' })]),
      h('div', { class: 'el-statistic__content' }, [bar('imd-el-skel-text', { width: '4.5em' })])
    ])
  })

  const ProgressSkeleton = defineComponent({
    name: 'ElementProgressSkeleton',
    props: { variant: String, strokeWidth: Number },
    setup: p => () => {
      if (p.variant === 'circle' || p.variant === 'dashboard') {
        return h('div', { class: 'el-progress el-progress--circle imd-el-skel-circle-wrap', role: 'status', 'aria-busy': 'true', 'aria-label': labels.progress }, [
          h('div', { class: 'imd-el-skel imd-el-skel-circle' })
        ])
      }
      const height = Math.max(p.strokeWidth ?? 6, 8)
      return h('div', { class: 'imd-el-skel-line-progress', role: 'status', 'aria-busy': 'true', 'aria-label': labels.progress }, [
        bar('imd-el-skel-bar', { height: height + 'px' }),
        bar('imd-el-skel-text', { width: '2.5em' })
      ])
    }
  })

  return { ImageSkeleton, AlertSkeleton, ButtonSkeleton, StatisticSkeleton, ProgressSkeleton }
}

function buildInputSkeletons(labels: ElementSkeletonLabels) {
  const SliderSkeleton = defineComponent({
    name: 'ElementSliderSkeleton',
    setup: () => () => h('div', { class: 'imd-el-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.slider }, [
      bar('imd-el-skel-track')
    ])
  })

  const RateSkeleton = defineComponent({
    name: 'ElementRateSkeleton',
    setup: () => () => h('div', { class: 'imd-el-skel-row imd-el-skel-rate', role: 'status', 'aria-busy': 'true', 'aria-label': labels.rate },
      Array.from({ length: 5 }, () => bar('imd-el-skel-star')))
  })

  const InputSkeleton = defineComponent({
    name: 'ElementInputSkeleton',
    props: { multiline: Boolean },
    setup: p => () => h('div', {
      class: ['imd-el-skel', p.multiline ? 'imd-el-skel-textarea' : 'imd-el-skel-input'],
      role: 'status',
      'aria-busy': 'true',
      'aria-label': labels.input
    })
  })

  const SwitchSkeleton = defineComponent({
    name: 'ElementSwitchSkeleton',
    props: { activeText: String },
    setup: p => () => h('div', { class: 'imd-el-skel-row imd-el-skel-switch', role: 'status', 'aria-busy': 'true', 'aria-label': labels.switch }, [
      bar('imd-el-skel-toggle'),
      p.activeText ? h('span', { class: 'imd-el-skel-caption' }, p.activeText) : bar('imd-el-skel-text', { width: '6em' })
    ])
  })

  const CheckboxSkeleton = defineComponent({
    name: 'ElementCheckboxSkeleton',
    setup: () => () => h('div', { class: 'imd-el-skel-row imd-el-skel-checkbox', role: 'status', 'aria-busy': 'true', 'aria-label': labels.checkbox }, [
      bar('imd-el-skel-box'),
      bar('imd-el-skel-text', { width: '10em' })
    ])
  })

  return { SliderSkeleton, RateSkeleton, InputSkeleton, SwitchSkeleton, CheckboxSkeleton }
}

export function createElementSkeletons(partial?: Partial<ElementSkeletonLabels>) {
  const labels = { ...defaultElementLabels, ...partial }
  return {
    ...buildDisplaySkeletons(labels),
    ...buildInputSkeletons(labels)
  }
}

export type ElementSkeletonSet = ReturnType<typeof createElementSkeletons>

export const defaultElementSkeletons = createElementSkeletons()
export const {
  ImageSkeleton,
  AlertSkeleton,
  StatisticSkeleton,
  ProgressSkeleton,
  SliderSkeleton,
  RateSkeleton,
  InputSkeleton,
  SwitchSkeleton,
  CheckboxSkeleton,
  ButtonSkeleton
} = defaultElementSkeletons
