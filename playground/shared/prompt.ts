import { kebab } from '@intelligent-md/core'
import { expressionSyntax } from '@intelligent-md/function-plot/contract'

export type LibraryId = 'astra' | 'element'
export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export type PromptMessage = { role: 'system' | ChatMessage['role']; content: string }

// Identify the active UI library catalog from its serialized contract components.
export function libraryFor(components: Record<string, unknown>): LibraryId {
  const element = ['Image', 'Timeline', 'VChartBar'].some(name => components[name] || components[kebab(name)])
  return element ? 'element' : 'astra'
}

// The specialized mean-value chart uses a fixed polynomial. Expose it only when requested.
export function requestsMeanValue(question: string) {
  return /中值定理|mean[ -]?value[ -]?(?:theorem|plot)|\bmvt\b|割线.*切线|切线.*割线/i.test(question)
}

const componentHints = {
  Badge: 'Use Badge for short status labels.',
  Select: 'Select displays each option’s label and binds its unique nonempty string value.',
  ProgressBar: 'ProgressBar shows completion from 0 to 100.',
  Meter: 'Meter shows usage from 0 to 100.',
  Checkbox: 'Put Checkbox labels in inline content.',
  Switch: 'Put Switch labels in inline content.',
  Toggle: 'Toggle uses pressed. Put its label in inline content.',
  Slider: 'Slider sets a numeric value.',
  NumberField: 'NumberField sets a numeric value.',
  SetValueButton: 'SetValueButton sets its numeric target.',
  TextField: 'Use TextField with multiline enabled for multi-line inputs.',
  Timeline: 'Wrap flows in Timeline. Only put TimelineItem inside Timeline.',
  Col: 'Put Col inside Row.',
  VChartQuadratic: 'Quadratic shows y=a(x-2)^2-1. Bind a to a Slider from -3 to 3 with step 0.1.',
  VChartTrig: 'Trig compares sin(x) and cos(x).',
  VChartBar: 'For bars give one value per label in each series.',
  VChartMap: 'Map is a schematic of Hangzhou and West Lake only. Share a bind key across ElMapSlider, VChartMap and ElLocateButton. The slider modelValue is {"zoom":12}.',
  VChartMeanValue: 'The mean value chart uses f(x)=6-0.17x^2. Bind its interval [a,b] to ElRangeSlider, 0 <= a < b <= 8.'
}

function imageHint(props?: { src?: { type: string }; previewSrcList?: unknown }) {
  if (props?.src?.type !== 'enum') return 'Use ordinary Markdown image syntax ![alt](url) for images.'
  const fields = props.previewSrcList ? 'Image src and previewSrcList' : 'Image src'
  return 'Use the supplied local keys only for ' + fields + '.'
}

export function buildPromptMessages(contract: string, history: readonly ChatMessage[]): PromptMessage[] {
  const schema = JSON.parse(contract)
  if (!['mdx', 'mdc'].includes(schema?.format) || !schema.components) throw new Error('contract')
  const mdx = schema.format === 'mdx'
  const componentName = (name: string) => mdx ? name : kebab(name)
  const library = libraryFor(schema.components)
  const latest = history.at(-1)?.content ?? ''
  const theorem = requestsMeanValue(latest)
  if (!theorem) delete schema.components[componentName('VChartMeanValue')]
  const image = schema.components[componentName('Image')]?.props
  const plot = componentName('FunctionPlot')
  if (schema.components[plot]) schema.components[plot].expressionSyntax = expressionSyntax
  const instructions = [
    'Answer in the user’s language using Markdown and only the supplied UI schema. Use a component only if it helps answer this question.',
    'Output the document directly. No outer code fences, imports, scripts, HTML or executable code.',
    'Use ordinary fenced Markdown with a language identifier for code samples. Keep inline code in backticks.',
    imageHint(image),
    'Put every component start and end on separate lines at column zero. Use strict JSON for typed values.',
    'Use the same bind="key" on compatible controls.',
    library === 'astra' ? 'Use AstraFoundry preset components only.' : 'Use Element Plus preset components directly.',
    'Never wrap math in backticks. Use math in Markdown and plot labels. Keep other component properties plain text.',
    ...Object.entries(componentHints).filter(([name]) => schema.components[componentName(name)]).map(([, hint]) => hint),
    mdx
      ? 'Use standard MDX (v2/v3). Use PascalCase component names. Strings: title="text". Numbers, booleans, arrays and objects: key={JSON}. Self-close components with content=none. Leave a blank line after opening block tags and before closing block tags so inner Markdown parses cleanly. Escape literal {, } and < in prose (never inside math or code).'
      : 'Use standard MDC (@nuxtjs/mdc). Plain text has NO colon, e.g. title="text". Every number, boolean, array and object needs a colon prefix and quotes, e.g. :value="2". Close even empty components with a separate :: line. When nesting components, use MORE colons on the outer container than inner ones (e.g. :::outer wrapping ::inner).',
    'Use only $...$ for inline LaTeX. For display equations put $$ on separate lines, like this:',
    '$$\n\\frac{1}{2}=0.5\n$$',
    ...(schema.components[plot] ? [
      'For graphs of y=f(x) use ' + plot + ' with one or more curves in the same axes. Use the same function in the plot and explanation. Choose a range showing the key features.',
      'curves[].expression is a numeric formula string in x, e.g. "x^2-4*x+3" or "sin(2*x)". Use explicit *, radians, log=ln, no LaTeX here. Declare every variable except x, pi and e in parameters. Use curves[].label for $...$.',
      'For adjustable functions, declare parameters with name, min, max, step and value on the plot itself. It provides its own sliders and number fields. Do not bind it to separate controls.',
      'If the plot cannot express the requested graph, use prose and equations.',
      mdx ? 'Syntax example: <FunctionPlot xMin={-4} xMax={4} curves={[{"expression":"sin(x)","label":"$y=\\\\sin x$"}]} />'
        : 'Syntax example:\n::function-plot{title="Graph" :xMin="-4" :xMax="4" :curves=\'[{"expression":"sin(x)","label":"$y=\\\\sin x$"}]\'}\n::'
    ] : []),
    'Missing data must be clearly labeled as illustrative. Never invent citations.',
    JSON.stringify(schema)
  ].join('\n')
  return [{ role: 'system', content: instructions }, ...history]
}
