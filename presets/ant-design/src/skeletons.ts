import { createElement as h } from 'react'
import { Skeleton } from 'antd'

export type AntDesignSkeletonLabels = {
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

export const defaultAntDesignSkeletonLabels: AntDesignSkeletonLabels = {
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

export function createAntDesignSkeletons(partial?: Partial<AntDesignSkeletonLabels>) {
  const labels = { ...defaultAntDesignSkeletonLabels, ...partial }

  function AntImageSkeleton() {
    return h('div', { className: 'imd-antd-skel-image-wrap', role: 'status', 'aria-busy': 'true', 'aria-label': labels.image },
      h(Skeleton.Image, { active: true }))
  }

  function AntAlertSkeleton() {
    return h('div', { className: 'imd-antd-skel-alert', role: 'status', 'aria-busy': 'true', 'aria-label': labels.alert },
      h(Skeleton.Input, { active: true, block: true }))
  }

  function AntStatisticSkeleton({ title }: { title?: string }) {
    return h('div', { className: 'imd-antd-skel-stat', role: 'status', 'aria-busy': 'true', 'aria-label': labels.statistic },
      title
        ? h('div', { className: 'imd-antd-skel-caption' }, title)
        : h(Skeleton.Input, { active: true, size: 'small', style: { width: '5em', minWidth: '5em' } }),
      h(Skeleton.Input, { active: true, style: { width: '6em', minWidth: '6em' } }))
  }

  function AntProgressSkeleton({ variant }: { variant?: string }) {
    if (variant === 'circle' || variant === 'dashboard') {
      return h('div', { className: 'imd-antd-skel-circle-wrap', role: 'status', 'aria-busy': 'true', 'aria-label': labels.progress },
        h(Skeleton.Avatar, { active: true, shape: 'circle', size: 120 }))
    }
    return h('div', { className: 'imd-antd-skel-stack', role: 'status', 'aria-busy': 'true', 'aria-label': labels.progress },
      h(Skeleton.Input, { active: true, size: 'small', style: { width: '7em', minWidth: '7em' } }),
      h(Skeleton.Input, { active: true, block: true, size: 'small', style: { height: 10 } }))
  }

  function AntSliderSkeleton() {
    return h('div', { className: 'imd-antd-skel-stack', role: 'status', 'aria-busy': 'true', 'aria-label': labels.slider },
      h(Skeleton.Input, { active: true, size: 'small', style: { width: '7em', minWidth: '7em' } }),
      h(Skeleton.Input, { active: true, block: true, size: 'small', style: { height: 12 } }))
  }

  function AntRateSkeleton() {
    return h('div', { className: 'imd-antd-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.rate },
      h(Skeleton.Input, { active: true, size: 'small', style: { width: '8em', minWidth: '8em' } }))
  }

  function AntInputSkeleton({ multiline }: { multiline?: boolean }) {
    return h('div', {
      className: multiline ? 'imd-antd-skel-textarea' : 'imd-antd-skel-input',
      role: 'status',
      'aria-busy': 'true',
      'aria-label': labels.input
    }, h(Skeleton.Input, { active: true, block: true, style: multiline ? { height: 64 } : undefined }))
  }

  function AntSwitchSkeleton() {
    return h('div', { className: 'imd-antd-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.switch },
      h(Skeleton.Button, { active: true, size: 'small', shape: 'round', style: { width: 44, minWidth: 44 } }),
      h(Skeleton.Input, { active: true, size: 'small', style: { width: '6em', minWidth: '6em' } }))
  }

  function AntCheckboxSkeleton() {
    return h('div', { className: 'imd-antd-skel-row', role: 'status', 'aria-busy': 'true', 'aria-label': labels.checkbox },
      h(Skeleton.Avatar, { active: true, shape: 'square', size: 16 }),
      h(Skeleton.Input, { active: true, size: 'small', style: { width: '8em', minWidth: '8em' } }))
  }

  function AntButtonSkeleton() {
    return h('div', { role: 'status', 'aria-busy': 'true', 'aria-label': labels.button },
      h(Skeleton.Button, { active: true }))
  }

  return {
    AntImageSkeleton,
    AntAlertSkeleton,
    AntStatisticSkeleton,
    AntProgressSkeleton,
    AntSliderSkeleton,
    AntRateSkeleton,
    AntInputSkeleton,
    AntSwitchSkeleton,
    AntCheckboxSkeleton,
    AntButtonSkeleton
  }
}

export type AntDesignSkeletonSet = ReturnType<typeof createAntDesignSkeletons>

export const defaultAntDesignSkeletons = createAntDesignSkeletons()
export const {
  AntImageSkeleton,
  AntAlertSkeleton,
  AntStatisticSkeleton,
  AntProgressSkeleton,
  AntSliderSkeleton,
  AntRateSkeleton,
  AntInputSkeleton,
  AntSwitchSkeleton,
  AntCheckboxSkeleton,
  AntButtonSkeleton
} = defaultAntDesignSkeletons
