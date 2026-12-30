import { expressionSyntax } from '@intelligent-md/function-plot/contract'

export type LibraryId = 'astra' | 'element' | 'reka'
export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export type PromptMessage = { role: 'system' | ChatMessage['role']; content: string }

// Identify the active UI library catalog from its serialized contract components.
export function libraryFor(components: Record<string, unknown>): LibraryId {
  if (components.NumberField || components['number-field']) return 'astra'
  if (components.Timeline || components.timeline || components.VChartBar || components['v-chart-bar']) return 'element'
  return 'reka'
}

// The specialized mean-value chart uses a fixed polynomial. Expose it only when requested.
export function requestsMeanValue(question: string) {
  return /中值定理|mean[ -]?value[ -]?(?:theorem|plot)|\bmvt\b|割线.*切线|切线.*割线/i.test(question)
}

function componentHints(library: LibraryId, theorem: boolean) {
  if (library === 'astra') {
    return [
      'Use AstraFoundry preset components only. Use the same bind="key" on compatible controls. Slider and NumberField set numeric values, Button sets its numeric target. ProgressBar and Meter read percentages from 0 to 100.',
      'Put checkbox and switch labels in their inline content. Use TextField with multiline={true} for multi-line inputs. Use math in Markdown and plot labels. Never wrap math in backticks.',
      'For adjustable functions, declare parameters with name, min, max, step and value on the plot itself. It provides its own sliders and number fields. Do not bind it to separate controls.'
    ]
  }
  if (library === 'element') {
    return [
      'Use Element Plus preset components directly. Use the same bind="key" on compatible controls to share a value. ProgressBar reads percentages from 0 to 100. Only put TimelineItem inside Timeline.',
      'Never wrap math in backticks. Use math in Markdown only. Keep component properties plain text.',
      'Image src and previewSrcList use the supplied local keys only. Put Col inside Row, and wrap flows in Timeline.',
      'Vue ECharts presets are fixed. Quadratic shows y=a(x-2)^2-1, bind a to a Slider from -3 to 3 with step 0.1. Trig compares sin(x) and cos(x). For bars give one value per label in each series.',
      'Map is a schematic of Hangzhou and West Lake only. Share a bind key across ElMapSlider, VChartMap and ElLocateButton. The slider modelValue is {"zoom":12}.',
      ...(theorem ? ['The mean value chart uses f(x)=6-0.17x^2. Bind its interval [a,b] to ElRangeSlider, 0 <= a < b <= 8.'] : [])
    ]
  }
  return [
    'Use Reka UI primitives, built-in layouts (Stack, Row, Grid, Box, Spacer, Divider), FunctionPlot and Map only.',
    'Share state across Slider, ProgressBar and Map with bind="key". Put Checkbox, Switch, Toggle and Button labels in their inline content.',
    'Put AccordionItem elements inside Accordion. Use Map with id and Button action="<id>.flyTo" (places: 杭州, 西湖) or "<id>.fitBounds".',
    'For POIs use Map markers, e.g. [{"lat":30.25,"lng":120.14,"label":"西湖"}]. For routes use routes, e.g. [{"color":"blue","points":[{"lat":30.27,"lng":120.15},{"lat":30.25,"lng":120.14}]}].',
    'Omit place to frame all markers and routes. Prefer supplied coordinates. Label approximate positions and straight-line itineraries as illustrative. Do not present them as road navigation.',
    'Never wrap math in backticks. Use math in Markdown and FunctionPlot labels. In JSON strings always use two backslashes for TeX commands.'
  ]
}

export function buildPromptMessages(contract: string, history: readonly ChatMessage[]): PromptMessage[] {
  const schema = JSON.parse(contract)
  if (!['mdx', 'mdc'].includes(schema?.format) || !schema.components) throw new Error('contract')
  const mdx = schema.format === 'mdx'
  const library = libraryFor(schema.components)
  const latest = history.at(-1)?.content ?? ''
  const theorem = requestsMeanValue(latest)
  if (!theorem) delete schema.components[mdx ? 'VChartMeanValue' : 'v-chart-mean-value']
  const plot = mdx ? 'FunctionPlot' : 'function-plot'
  if (schema.components[plot]) schema.components[plot].expressionSyntax = expressionSyntax
  const instructions = [
    'Answer in the user’s language using Markdown and only the supplied UI schema. Use a component only if it helps answer this question.',
    'Output the document directly. No outer code fences, imports, scripts, HTML or executable code.',
    'Put every component start and end on separate lines at column zero. Use strict JSON for typed values.',
    ...componentHints(library, theorem),
    mdx
      ? 'Use standard MDX (v2/v3). Use PascalCase component names. Strings: title="text". Numbers, booleans, arrays and objects: key={JSON}. Self-close components with content=none. Leave a blank line after opening block tags and before closing block tags so inner Markdown parses cleanly. Escape literal {, } and < in prose (never inside math or code).'
      : 'Use standard MDC (@nuxtjs/mdc). Plain text has NO colon, e.g. title="text". Every number, boolean, array and object needs a colon prefix and quotes, e.g. :value="2". Close even empty components with a separate :: line. When nesting components, use MORE colons on the outer container than inner ones (e.g. :::outer wrapping ::inner).',
    'Use only $...$ for inline LaTeX. For display equations put $$ on separate lines, like this:',
    '$$\n\\frac{1}{2}=0.5\n$$',
    ...(schema.components[plot] ? [
      'For graphs of y=f(x) use ' + plot + ' with one or more curves in the same axes. Use the same function in the plot and explanation. Choose a range showing the key features.',
      'curves[].expression is a numeric formula string in x, e.g. "x^2-4*x+3" or "sin(2*x)". Use explicit *, radians, log=ln, no LaTeX here. Declare every variable except x, pi and e in parameters. Use curves[].label for $...$.',
      'If the plot cannot express the requested graph, use prose and equations.',
      mdx ? 'Syntax example: <FunctionPlot xMin={-4} xMax={4} curves={[{"expression":"sin(x)","label":"$y=\\\\sin x$"}]} />'
        : 'Syntax example:\n::function-plot{title="Graph" :xMin="-4" :xMax="4" :curves=\'[{"expression":"sin(x)","label":"$y=\\\\sin x$"}]\'}\n::'
    ] : []),
    'Missing data must be clearly labeled as illustrative. Never invent citations.',
    JSON.stringify(library === 'reka'
      ? { ...schema, context: { initialState: { zoom: 12 }, places: ['杭州', '西湖'], map: 'OpenStreetMap with local place lookup' } }
      : schema)
  ].join('\n')
  return [{ role: 'system', content: instructions }, ...history]
}
