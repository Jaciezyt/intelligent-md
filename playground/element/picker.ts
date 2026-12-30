import { h } from 'vue'
import { ElButton, ElOption, ElOptionGroup, ElSelect, ElSpace, ElText } from 'element-plus'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import type { Locale } from '../shared/i18n.ts'
import { groupTitle, playgroundCopy, sampleTitle } from '../shared/playground-i18n.ts'
import { groups, samples } from './examples.ts'

export function samplePicker(i: number, disabled: boolean, selectSample: (index: number) => void, locale: Locale = 'zh') {
  const copy = playgroundCopy[locale]
  return h(ElSpace, { class: 'samples' }, () => [
    h(ElSelect, {
      ariaLabel: copy.samplePickerAria,
      modelValue: i,
      disabled,
      'onUpdate:modelValue': (value: unknown) => selectSample(Number(value))
    }, () => groups.map(([label, items]) => h(ElOptionGroup, { label: groupTitle(label, locale), key: label }, () =>
      items.map(item => h(ElOption, {
        label: sampleTitle('element', item[2], item[0], locale),
        key: item[2],
        value: samples.indexOf(item)
      }))))),
    h(ElButton, { icon: ArrowLeft, 'aria-label': copy.prevSample, disabled: disabled || i === 0, onClick: () => selectSample(i - 1) }),
    h(ElButton, { icon: ArrowRight, 'aria-label': copy.nextSample, disabled: disabled || i === samples.length - 1, onClick: () => selectSample(i + 1) }),
    h(ElText, { type: 'info', size: 'small' }, () => (i + 1) + ' / ' + samples.length)
  ])
}
