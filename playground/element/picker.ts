import { h } from 'vue'
import { ElButton, ElOption, ElOptionGroup, ElSelect, ElSpace, ElText } from 'element-plus'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { groups, samples } from './examples.ts'

export function samplePicker(i: number, disabled: boolean, selectSample: (index: number) => void) {
  return h(ElSpace, { class: 'samples' }, () => [
    h(ElSelect, {
      ariaLabel: '示例话题',
      modelValue: i,
      disabled,
      'onUpdate:modelValue': (value: unknown) => selectSample(Number(value))
    }, () => groups.map(([label, items]) => h(ElOptionGroup, { label, key: label }, () =>
      items.map(item => h(ElOption, { label: item[0], key: item[2], value: samples.indexOf(item) }))))),
    h(ElButton, { icon: ArrowLeft, 'aria-label': '上一个示例', disabled: disabled || i === 0, onClick: () => selectSample(i - 1) }),
    h(ElButton, { icon: ArrowRight, 'aria-label': '下一个示例', disabled: disabled || i === samples.length - 1, onClick: () => selectSample(i + 1) }),
    h(ElText, { type: 'info', size: 'small' }, () => (i + 1) + ' / ' + samples.length)
  ])
}
