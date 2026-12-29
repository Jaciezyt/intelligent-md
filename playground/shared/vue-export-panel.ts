import { computed, defineComponent, h, ref, watch, type PropType } from 'vue'
import { blogIntegrationSnippet, downloadTextFile, exportForBlog, type BlogExportTarget } from './export.ts'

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
    const tab = ref<'file' | 'usage'>('file')
    const copied = ref('')

    watch(() => props.target, next => {
      targetFormat.value = next.format
      tab.value = 'file'
    })

    const result = computed(() => exportForBlog(props.target, {
      format: targetFormat.value,
      mode: mode.value,
      includeFrontmatter: includeFrontmatter.value,
      mdcProps: mdcProps.value
    }))

    const activeText = computed(() => (
      tab.value === 'file' ? result.value.content : blogIntegrationSnippet(targetFormat.value, mode.value)
    ))

    async function handleCopy() {
      const text = activeText.value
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
          ['static', '静态零依赖（固化当前状态）'],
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
      h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px' } }, [
        h('button', {
          type: 'button',
          style: { ...btnStyle, fontWeight: tab.value === 'file' ? '600' : '400', opacity: tab.value === 'file' ? 1 : 0.7 },
          onClick: () => { tab.value = 'file' }
        }, `导出文件 (${result.value.filename})`),
        h('button', {
          type: 'button',
          style: { ...btnStyle, fontWeight: tab.value === 'usage' ? '600' : '400', opacity: tab.value === 'usage' ? 1 : 0.7 },
          onClick: () => { tab.value = 'usage' }
        }, '博客端接入代码')
      ]),
      h('pre', { class: props.codeClass }, activeText.value),
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '12px' } }, [
        h('button', { type: 'button', style: btnStyle, onClick: handleCopy }, copied.value || (tab.value === 'file' ? '复制博客源码' : '复制接入代码')),
        tab.value === 'file' && h('button', {
          type: 'button',
          style: btnStyle,
          onClick: () => downloadTextFile(result.value.filename, result.value.content)
        }, '下载 ' + result.value.filename)
      ])
    ])
  }
})
