import { defineComponent, h } from 'vue'

const bar = (className: string, style?: Record<string, string>) =>
  h('span', { class: 'imd-el-skel ' + className, style, 'aria-hidden': 'true' })

export const ChartSkeleton = defineComponent({
  name: 'ElementChartSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel imd-el-skel-chart', role: 'status', 'aria-busy': 'true', 'aria-label': '图表加载中' })
})

export const ImageSkeleton = defineComponent({
  name: 'ElementImageSkeleton',
  setup: () => () => h('div', { class: 'el-image imd-el-skel', role: 'status', 'aria-busy': 'true', 'aria-label': '图片加载中' })
})

export const AlertSkeleton = defineComponent({
  name: 'ElementAlertSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel imd-el-skel-alert', role: 'status', 'aria-busy': 'true', 'aria-label': '提示加载中' })
})

export const StatisticSkeleton = defineComponent({
  name: 'ElementStatisticSkeleton',
  props: { title: String },
  setup: p => () => h('div', { class: 'el-statistic', role: 'status', 'aria-busy': 'true', 'aria-label': '指标加载中' }, [
    h('div', { class: 'el-statistic__head' }, [p.title || bar('imd-el-skel-text', { width: '5em' })]),
    h('div', { class: 'el-statistic__content' }, [bar('imd-el-skel-text', { width: '4.5em' })])
  ])
})

export const ProgressSkeleton = defineComponent({
  name: 'ElementProgressSkeleton',
  props: { type: String, strokeWidth: Number },
  setup: p => () => {
    if (p.type === 'circle' || p.type === 'dashboard') {
      return h('div', { class: 'el-progress el-progress--circle imd-el-skel-circle-wrap', role: 'status', 'aria-busy': 'true', 'aria-label': '进度加载中' }, [
        h('div', { class: 'imd-el-skel imd-el-skel-circle' })
      ])
    }
    const height = Math.max(p.strokeWidth ?? 6, 8)
    return h('div', { class: 'imd-el-skel-line-progress', role: 'status', 'aria-busy': 'true', 'aria-label': '进度加载中' }, [
      bar('imd-el-skel-bar', { height: height + 'px' }),
      bar('imd-el-skel-text', { width: '2.5em' })
    ])
  }
})

export const SliderSkeleton = defineComponent({
  name: 'ElementSliderSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': '滑块加载中' }, [
    bar('imd-el-skel-track')
  ])
})

export const RateSkeleton = defineComponent({
  name: 'ElementRateSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel-row imd-el-skel-rate', role: 'status', 'aria-busy': 'true', 'aria-label': '评分加载中' },
    Array.from({ length: 5 }, () => bar('imd-el-skel-star')))
})

export const InputSkeleton = defineComponent({
  name: 'ElementInputSkeleton',
  props: { type: String },
  setup: p => () => h('div', {
    class: ['imd-el-skel', p.type === 'textarea' ? 'imd-el-skel-textarea' : 'imd-el-skel-input'],
    role: 'status',
    'aria-busy': 'true',
    'aria-label': '输入框加载中'
  })
})

export const SwitchSkeleton = defineComponent({
  name: 'ElementSwitchSkeleton',
  props: { activeText: String },
  setup: p => () => h('div', { class: 'imd-el-skel-row imd-el-skel-switch', role: 'status', 'aria-busy': 'true', 'aria-label': '开关加载中' }, [
    bar('imd-el-skel-toggle'),
    p.activeText ? h('span', { class: 'imd-el-skel-caption' }, p.activeText) : bar('imd-el-skel-text', { width: '6em' })
  ])
})

export const CheckboxSkeleton = defineComponent({
  name: 'ElementCheckboxSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel-row imd-el-skel-checkbox', role: 'status', 'aria-busy': 'true', 'aria-label': '选项加载中' }, [
    bar('imd-el-skel-box'),
    bar('imd-el-skel-text', { width: '10em' })
  ])
})

export const ButtonSkeleton = defineComponent({
  name: 'ElementButtonSkeleton',
  setup: () => () => h('div', { class: 'imd-el-skel imd-el-skel-button', role: 'status', 'aria-busy': 'true', 'aria-label': '按钮加载中' })
})
