import { computed, defineComponent, h, ref, watch, type PropType } from 'vue'
import { downloadTextFile, exportForBlog, type BlogExportTarget } from './export.ts'

const barStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  alignItems: 'center',
  marginBottom: '12px',
  fontSize: '13px'
} as const

const groupStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px'
} as const

const selectStyle = {
  padding: '4px 8px',
  borderRadius: '6px',
  border: '1px solid currentColor',
  background: 'transparent',
  color: 'inherit',
  fontSize: '13px'
} as const

const btnStyle = {
  padding: '6px 12px',
  borderRadius: '6px',
  border: '1px solid currentColor',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  fontSize: '13px'
} as const

function renderSelect(
  label: string,
  ariaLabel: string,
  value: string,
  options: Array<[string, string]>,
  onChange: (next: string) => void
) {
  return h('label', { style: groupStyle }, [
    label,
    h('select', {
      'aria-label': ariaLabel,
      style: selectStyle,
      value,
      onChange: (e: Event) => onChange((e.target as HTMLSelectElement).value)
    }, options.map(([val, text]) => h('option', { value: val }, text)))
  ])
}

export const VueBlogExportPanel = defineComponent({
  name: 'VueBlogExportPanel',
  props: {
    target: { type: Object as PropType<BlogExportTarget>, required: true },
    codeClass: { type: String, default: 'code' },
    onCopy: Function as PropType<(text: string) => void>
  },
  setup(props) {
    const targetFormat = ref<'mdx' | 'mdc'>(props.target.format)
    const mode = ref<'static' | 'interactive'>('static')
    const includeFrontmatter = ref(true)
    const mdcProps = ref<'auto' | 'yaml'>('auto')
    const copied = ref('')

    watch(() => props.target, next => {
      targetFormat.value = next.format
    })

    const result = computed(() => exportForBlog(props.target, {
      format: targetFormat.value,
      mode: mode.value,
      includeFrontmatter: includeFrontmatter.value,
      mdcProps: mdcProps.value
    }))

    async function handleCopy() {
      const text = result.value.content
      if (props.onCopy) {
        props.onCopy(text)
        return
      }
      try {
        await navigator.clipboard.writeText(text)
        copied.value = '已复制'
      } catch {
        copied.value = '请手动复制'
      }
      setTimeout(() => {
        copied.value = ''
      }, 2000)
    }

    return () => h('div', [
      h('div', { style: barStyle }, [
        renderSelect('目标格式', '导出格式', targetFormat.value, [
          ['mdx', 'MDX (Next.js / Astro / Docusaurus)'],
          ['mdc', 'MDC (Nuxt Content / @nuxtjs/mdc)']
        ], v => { targetFormat.value = v === 'mdc' ? 'mdc' : 'mdx' }),
        renderSelect('模式', '导出模式', mode.value, [
          ['static', '静态零依赖（固化状态）'],
          ['interactive', '交互适配（保留 bind / action）']
        ], v => { mode.value = v === 'interactive' ? 'interactive' : 'static' }),
        targetFormat.value === 'mdc' && renderSelect('属性', 'MDC 属性风格', mdcProps.value, [
          ['auto', '自动（复杂值用 YAML）'],
          ['yaml', '全部 YAML 块']
        ], v => { mdcProps.value = v === 'yaml' ? 'yaml' : 'auto' }),
        h('label', { style: groupStyle }, [
          h('input', {
            type: 'checkbox',
            checked: includeFrontmatter.value,
            onChange: (e: Event) => {
              includeFrontmatter.value = (e.target as HTMLInputElement).checked
            }
          }),
          'Frontmatter'
        ])
      ]),
      h('pre', { class: props.codeClass }, result.value.content),
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '12px' } }, [
        h('button', { type: 'button', style: btnStyle, onClick: handleCopy }, copied.value || '复制博客源码'),
        h('button', {
          type: 'button',
          style: btnStyle,
          onClick: () => downloadTextFile(result.value.filename, result.value.content)
        }, '下载 ' + result.value.filename)
      ])
    ])
  }
})
