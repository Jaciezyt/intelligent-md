import { Comment, defineComponent, h, isVNode, Text, type PropType, type VNodeChild } from 'vue'
import { ElAlert, ElButton, ElCheckbox, ElInput, ElProgress, ElSwitch } from 'element-plus'

function hasSlotContent(nodes: VNodeChild[] | undefined): boolean {
  if (!nodes?.length) return false
  return nodes.some(node => {
    if (typeof node === 'string') return node.trim().length > 0
    if (typeof node === 'number') return true
    if (isVNode(node)) {
      if (node.type === Comment) return false
      if (node.type === Text) return typeof node.children === 'string' && node.children.trim().length > 0
      return true
    }
    return false
  })
}

export const ElementAlertView = defineComponent({
  name: 'ElementAlertView',
  props: {
    title: String,
    description: String,
    tone: String as PropType<'info' | 'success' | 'warning' | 'danger'>,
    showIcon: { type: Boolean, default: true },
    closable: { type: Boolean, default: false }
  },
  setup(props, { slots }) {
    return () => {
      const content = slots.default?.()
      const type: 'info' | 'success' | 'warning' | 'error' = props.tone === 'danger' ? 'error' : (props.tone ?? 'info')
      const alertProps = {
        title: props.title ?? '',
        description: props.description,
        type,
        showIcon: props.showIcon,
        closable: props.closable
      }
      return hasSlotContent(content)
        ? h(ElAlert, alertProps, { default: () => content })
        : h(ElAlert, alertProps)
    }
  }
})

export const ElementProgressBarView = defineComponent({
  name: 'ElementProgressBarView',
  props: {
    value: { type: Number, default: 0 },
    label: String,
    variant: String as PropType<'line' | 'circle' | 'dashboard'>,
    status: String as PropType<'success' | 'warning' | 'exception'>,
    strokeWidth: Number
  },
  setup(props) {
    return () => {
      const progress = h(ElProgress, {
        percentage: props.value,
        type: props.variant,
        status: props.status,
        strokeWidth: props.strokeWidth
      })
      if (!props.label || props.variant === 'circle' || props.variant === 'dashboard') return progress
      return h('div', { class: 'imd-el-progress-wrap' }, [
        h('div', { class: 'imd-el-progress-label' }, props.label),
        progress
      ])
    }
  }
})

export const ElementSwitchView = defineComponent({
  name: 'ElementSwitchView',
  props: {
    modelValue: Boolean,
    label: String,
    activeText: String,
    inactiveText: String
  },
  emits: ['update:modelValue'],
  setup(props, { emit, slots }) {
    return () => {
      const content = slots.default?.()
      const control = h(ElSwitch, {
        modelValue: props.modelValue,
        ariaLabel: props.label,
        activeText: props.activeText,
        inactiveText: props.inactiveText,
        'onUpdate:modelValue': (value: unknown) => emit('update:modelValue', value === true)
      })
      if (!hasSlotContent(content)) return control
      return h('label', { class: 'imd-el-switch-row' }, [
        control,
        h('span', { class: 'imd-el-switch-label' }, content)
      ])
    }
  }
})

export const ElementTextFieldView = defineComponent({
  name: 'ElementTextFieldView',
  props: {
    modelValue: { type: String, default: '' },
    label: String,
    placeholder: String,
    multiline: Boolean
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h(ElInput, {
      modelValue: props.modelValue,
      ariaLabel: props.label,
      placeholder: props.placeholder,
      type: props.multiline ? 'textarea' : 'text',
      'onUpdate:modelValue': (value: string) => emit('update:modelValue', value)
    })
  }
})

export const ElementButtonView = defineComponent({
  name: 'ElementButtonView',
  props: {
    tone: String as PropType<'primary' | 'success' | 'warning' | 'danger' | 'info'>,
    plain: Boolean,
    disabled: Boolean
  },
  emits: ['press'],
  setup(props, { emit, slots }) {
    return () => h(ElButton, {
      type: props.tone,
      plain: props.plain,
      disabled: props.disabled,
      onClick: () => emit('press')
    }, slots)
  }
})

export const ElementTaskCheckbox = defineComponent({
  name: 'ElementTaskCheckbox',
  props: {
    checked: { type: Boolean, default: false },
    disabled: { type: Boolean, default: true }
  },
  setup(props) {
    return () => h(ElCheckbox, {
      class: 'imd-el-task-checkbox',
      modelValue: props.checked,
      disabled: props.disabled,
      tabindex: -1
    })
  }
})
