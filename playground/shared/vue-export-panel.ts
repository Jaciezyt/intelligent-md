import { computed, defineComponent, h, ref, watch, type PropType } from 'vue'
import { blogIntegrationSnippet, downloadTextFile, exportForBlog, type BlogExportTarget } from './export.ts'
import type { Locale } from './i18n.ts'
import { playgroundCopy } from './playground-i18n.ts'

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
  background: 'var(--el-bg-color, transparent)',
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

function renderPanelView(options: {
  locale: Locale
  targetFormat: 'mdx' | 'mdc'
  mode: 'static' | 'interactive'
  includeFrontmatter: boolean
  mdcProps: 'auto' | 'yaml'
  tab: 'file' | 'usage'
  copied: string
  filename: string
  content: string
  activeText: string
  codeClass: string
  setFormat: (v: 'mdx' | 'mdc') => void
  setMode: (v: 'static' | 'interactive') => void
  setFrontmatter: (v: boolean) => void
  setMdcProps: (v: 'auto' | 'yaml') => void
  setTab: (v: 'file' | 'usage') => void
  onCopy: () => void
}) {
  const text = playgroundCopy[options.locale].vueExport
  return h('div', [
    h('div', { style: barStyle }, [
      renderSelect(text.format, text.formatAria, options.targetFormat, [
        ['mdx', 'MDX (Next.js / Astro / Docusaurus)'],
        ['mdc', 'MDC (Nuxt Content / @nuxtjs/mdc)']
      ], v => options.setFormat(v === 'mdc' ? 'mdc' : 'mdx')),
      renderSelect(text.mode, text.modeAria, options.mode, [
        ['static', text.modeStatic],
        ['interactive', text.modeInteractive]
      ], v => options.setMode(v === 'interactive' ? 'interactive' : 'static')),
      options.targetFormat === 'mdc' && renderSelect(text.mdcProps, text.mdcPropsAria, options.mdcProps, [
        ['auto', text.mdcAuto],
        ['yaml', text.mdcYaml]
      ], v => options.setMdcProps(v === 'yaml' ? 'yaml' : 'auto')),
      h('label', { style: groupStyle }, [
        h('input', {
          type: 'checkbox',
          checked: options.includeFrontmatter,
          onChange: (e: Event) => options.setFrontmatter((e.target as HTMLInputElement).checked)
        }),
        'Frontmatter'
      ])
    ]),
    h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px' } }, [
      h('button', {
        type: 'button',
        style: { ...btnStyle, fontWeight: options.tab === 'file' ? '600' : '400', opacity: options.tab === 'file' ? 1 : 0.7 },
        onClick: () => options.setTab('file')
      }, text.tabFile(options.filename)),
      h('button', {
        type: 'button',
        style: { ...btnStyle, fontWeight: options.tab === 'usage' ? '600' : '400', opacity: options.tab === 'usage' ? 1 : 0.7 },
        onClick: () => options.setTab('usage')
      }, text.tabUsage)
    ]),
    h('pre', { class: options.codeClass }, options.activeText),
    h('div', { style: { display: 'flex', gap: '10px', marginTop: '12px' } }, [
      h('button', { type: 'button', style: btnStyle, onClick: options.onCopy },
        options.copied || (options.tab === 'file' ? text.copyFile : text.copyUsage)),
      options.tab === 'file' && h('button', {
        type: 'button',
        style: btnStyle,
        onClick: () => downloadTextFile(options.filename, options.content)
      }, text.download(options.filename))
    ])
  ])
}

export const VueBlogExportPanel = defineComponent({
  name: 'VueBlogExportPanel',
  props: {
    target: { type: Object as PropType<BlogExportTarget>, required: true },
    locale: { type: String as PropType<Locale>, default: 'zh' },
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
    }, props.locale))

    const activeText = computed(() => (
      tab.value === 'file' ? result.value.content : blogIntegrationSnippet(targetFormat.value, mode.value, props.locale)
    ))

    async function handleCopy() {
      const text = activeText.value
      if (props.onCopy) {
        props.onCopy(text)
        return
      }
      const copy = playgroundCopy[props.locale]
      try {
        await navigator.clipboard.writeText(text)
        copied.value = copy.copied
      } catch {
        copied.value = copy.copyManual
      }
      setTimeout(() => {
        copied.value = ''
      }, 2000)
    }

    return () => renderPanelView({
      locale: props.locale,
      targetFormat: targetFormat.value,
      mode: mode.value,
      includeFrontmatter: includeFrontmatter.value,
      mdcProps: mdcProps.value,
      tab: tab.value,
      copied: copied.value,
      filename: result.value.filename,
      content: result.value.content,
      activeText: activeText.value,
      codeClass: props.codeClass,
      setFormat: v => { targetFormat.value = v },
      setMode: v => { mode.value = v },
      setFrontmatter: v => { includeFrontmatter.value = v },
      setMdcProps: v => { mdcProps.value = v },
      setTab: v => { tab.value = v },
      onCopy: () => { void handleCopy() }
    })
  }
})
