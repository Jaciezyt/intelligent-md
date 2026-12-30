export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
/** Half-open UTF-16 offsets in the original input. */
export type RangeInSource = { start: number; end: number }

export type ComponentNode = {
  type: 'component'
  name: string
  id?: string
  bind?: string
  action?: string
  args?: Record<string, Json>
  props: Record<string, Json>
  children: DocNode[]
  /** Present only while this component's opening tag or props are still streaming. */
  streaming?: true
}

export type ImageNode = {
  type: 'image'
  url: string
  alt: string
  title?: string
  width?: number
  height?: number
}

export type TableAlign = 'left' | 'center' | 'right' | null
export type TableCellNode = { type: 'tableCell'; children: DocNode[] }
export type TableRowNode = { type: 'tableRow'; children: TableCellNode[] }
export type TableNode = { type: 'table'; align?: readonly TableAlign[]; children: TableRowNode[] }

export type CalloutKind =
  | 'note'
  | 'abstract'
  | 'info'
  | 'todo'
  | 'tip'
  | 'important'
  | 'success'
  | 'question'
  | 'warning'
  | 'caution'
  | 'failure'
  | 'danger'
  | 'bug'
  | 'example'
  | 'quote'

export type CalloutDialect = 'github' | 'obsidian' | 'container' | 'mkdocs' | 'bold'

export type CalloutNode = {
  type: 'callout'
  kind: CalloutKind
  dialect: CalloutDialect
  title?: string
  titleNodes?: DocNode[]
  foldable?: 'expanded' | 'collapsed'
  children: DocNode[]
}

export type DialectOptions = {
  /** GitHub Alerts: > [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION]. */
  githubAlerts?: boolean
  /** Obsidian Callouts: 15 kinds, 30+ aliases, custom titles, and foldable +/- toggles. */
  obsidianCallouts?: boolean
  /** Docusaurus / VitePress / VuePress :::type containers (active in MDX format only). */
  containers?: boolean
  /** MkDocs / Python-Markdown !!! / ??? / ???+ admonitions. */
  mkdocs?: boolean
  /** Classic bold-prefix callouts: > **Note:** / > **提示：**. */
  boldCallouts?: boolean
  /** Inline keyboard keys: <kbd>⌘K</kbd>. */
  kbd?: boolean
  /** Inline highlights: ==text== and <mark>text</mark>. */
  mark?: boolean
  /** GFM autolink literals: bare URLs (https://..., www....) and emails (user@example.com). */
  autolinkLiterals?: boolean
  /** Fenced code block meta info string (title="...", [file], {1,3-5}, live). Defaults to true. */
  codeMeta?: boolean
}

export type DialectsConfig = boolean | DialectOptions
export type ResolvedDialects = Required<DialectOptions>

type Leaf<T extends string> = { [K in T]: { type: K } }[T]
export type DocNode =
  | (Leaf<'text' | 'inlineCode' | 'inlineMath' | 'math' | 'kbd'> & { value: string })
  | { type: 'code'; value: string; lang?: string; meta?: string }
  | { type: 'heading'; depth: 1 | 2 | 3 | 4 | 5 | 6; children: DocNode[] }
  | (Leaf<'paragraph' | 'strong' | 'emphasis' | 'delete' | 'blockquote' | 'mark'> & { children: DocNode[] })
  | CalloutNode
  | { type: 'list'; ordered: boolean; start?: number; children: DocNode[] }
  | { type: 'listItem'; checked?: boolean; children: DocNode[] }
  | { type: 'link'; url: string; children: DocNode[] }
  | ImageNode
  | TableNode
  | TableRowNode
  | TableCellNode
  | Leaf<'break' | 'thematicBreak'>
  | ComponentNode

export type DocumentTree = {
  type: 'root'
  frontmatter?: Record<string, Json>
  children: DocNode[]
}
export type PendingPlaceholder = {
  name: string
  parent: string
  index: number
  range: RangeInSource
  props: Record<string, Json>
}
export type Diagnostic = {
  code: string
  stage: 'parse' | 'validate' | 'state' | 'render' | 'action' | 'service'
  severity: 'warning' | 'error'
  range?: RangeInSource
  nodeKey?: string
  recovery: 'text' | 'default' | 'disable' | 'keep' | 'retry'
  message: string
}
export type DiagnosticEvent = {
  documentId: string
  revision: number
  kind: 'added' | 'resolved'
  diagnostic: Diagnostic
}

type Length = { minLength?: number; maxLength?: number }
export type Shape = { required?: boolean; nullable?: boolean; default?: Json } & (
  | { type: 'number' | 'integer'; min?: number; max?: number }
  | ({ type: 'string' } & Length)
  | { type: 'boolean' }
  | { type: 'enum'; values: readonly (string | number | boolean)[] }
  | ({ type: 'array'; items: Shape } & Length)
  | { type: 'object'; fields: Record<string, Shape> }
)

export type PreviewConfig =
  | true
  | 'partial'
  | { items: string }
  | { partial: true; atomic?: readonly string[]; require?: readonly string[] }

export type ComponentContract = {
  name: string
  content: 'none' | 'inline' | 'blocks'
  /** Reserved for the standard, presentation-only layout contracts. */
  layout?: true
  /** Local view safe before its ancestors close. Use 'partial' or { items } for incremental prop streaming. */
  preview?: PreviewConfig
  props: Record<string, Shape>
  aliases?: readonly string[]
  description?: string
  examples?: { mdx?: string; mdc?: string }
  model?: { prop: string; event: string }
  events?: Record<string, Shape>
  actions?: Record<string, Shape>
  services?: readonly string[]
  requires?: { props?: Record<string, readonly string[]>; actions?: Record<string, readonly string[]> }
}
