import ts from 'typescript'
import type { Json } from '@intelligent-md/core'
import { getLeadingJsDocComment } from './jsdoc.ts'
import {
  collectDefaultsObject,
  collectDestructureDefaults,
  extractDefaultFromFactory,
  extractTopLevelBlocks,
  parseRuntimeEmitsArg,
  parseRuntimePropsArg,
  propertyNameText,
  scanTemplateSlots,
  type SfcBlock,
  type SfcRuntimeProp
} from './sfc-blocks.ts'

export { extractJsonLiteral, type SfcBlock, type SfcRuntimeProp } from './sfc-blocks.ts'

export type SfcModelDecl = {
  propName: string
  typeText?: string
  required?: boolean
  defaultValue?: Json
}

export type ParsedSfc = {
  file: string
  hasScript: boolean
  hasScriptSetup: boolean
  scriptLang: string
  hasTemplate: boolean
  templateHasDefaultSlot: boolean
  templateNamedSlots: string[]
  templateHasDynamicSlot: boolean
  hasDefineSlots: boolean
  defaults: Record<string, Json>
  runtimeProps?: Record<string, SfcRuntimeProp>
  runtimeEmits: string[]
  models: SfcModelDecl[]
  jsDocComment?: string
  unavailableReasons: string[]
  templateUnavailableReason?: string
  virtualTs: string
}

type SetupAnalysis = {
  propsTypeText?: string
  slotsTypeText?: string
  emitsTypeText?: string
  defaults: Record<string, Json>
  runtimeProps?: Record<string, SfcRuntimeProp>
  runtimeEmits: string[]
  models: SfcModelDecl[]
  retainedDecls: string[]
  jsDocComment?: string
}

const SUPPORTED_SCRIPT_LANGS = new Set(['', 'js', 'jsx', 'ts', 'tsx'])

function inspectDefineModel(call: ts.CallExpression, source: string, models: SfcModelDecl[]) {
  const typeArg = call.typeArguments?.[0]
  const typeText = typeArg ? source.slice(typeArg.pos, typeArg.end).trim() : undefined
  let propName = 'modelValue'
  let optionsArg: ts.Expression | undefined
  if (call.arguments[0] && ts.isStringLiteral(call.arguments[0])) {
    propName = call.arguments[0].text
    optionsArg = call.arguments[1]
  } else {
    optionsArg = call.arguments[0]
  }
  const decl: SfcModelDecl = { propName, typeText }
  if (optionsArg && ts.isObjectLiteralExpression(optionsArg)) {
    for (const prop of optionsArg.properties) {
      if (!ts.isPropertyAssignment(prop)) continue
      const key = propertyNameText(prop.name)
      if (key === 'required' && prop.initializer.kind === ts.SyntaxKind.TrueKeyword) decl.required = true
      if (key === 'default') {
        const val = extractDefaultFromFactory(prop.initializer)
        if (val !== undefined) decl.defaultValue = val
      }
    }
  }
  models.push(decl)
}

function handleDefinePropsCall(
  call: ts.CallExpression,
  code: string,
  result: SetupAnalysis,
  binding?: ts.BindingName
) {
  if (call.typeArguments?.[0]) {
    result.propsTypeText = code.slice(call.typeArguments[0].pos, call.typeArguments[0].end).trim()
  } else if (call.arguments[0]) {
    result.runtimeProps = parseRuntimePropsArg(call.arguments[0])
  }
  if (binding) collectDestructureDefaults(binding, result.defaults)
}

function handleSetupMacro(
  call: ts.CallExpression,
  code: string,
  result: SetupAnalysis,
  binding?: ts.BindingName
) {
  if (!ts.isIdentifier(call.expression)) return
  switch (call.expression.text) {
    case 'withDefaults':
      if (call.arguments.length >= 2) {
        if (ts.isCallExpression(call.arguments[0])) handleSetupMacro(call.arguments[0], code, result, binding)
        collectDefaultsObject(call.arguments[1], result.defaults)
      }
      return
    case 'defineProps':
      handleDefinePropsCall(call, code, result, binding)
      return
    case 'defineSlots':
      if (call.typeArguments?.[0]) result.slotsTypeText = code.slice(call.typeArguments[0].pos, call.typeArguments[0].end).trim()
      return
    case 'defineEmits':
      if (call.typeArguments?.[0]) result.emitsTypeText = code.slice(call.typeArguments[0].pos, call.typeArguments[0].end).trim()
      else if (call.arguments[0]) result.runtimeEmits.push(...parseRuntimeEmitsArg(call.arguments[0]))
      return
    case 'defineModel':
      inspectDefineModel(call, code, result.models)
      return
  }
}

function analyzeSetupScript(code: string, file: string): SetupAnalysis {
  const sf = ts.createSourceFile(file + '.setup.ts', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const result: SetupAnalysis = { defaults: {}, runtimeEmits: [], models: [], retainedDecls: [] }
  if (sf.statements.length > 0) result.jsDocComment = getLeadingJsDocComment(code, sf.statements[0].pos)

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) || ts.isInterfaceDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
      result.retainedDecls.push(code.slice(stmt.pos, stmt.end))
    }
  }

  function walk(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
      handleSetupMacro(node.initializer, code, result, node.name)
      return
    }
    if (ts.isCallExpression(node)) {
      handleSetupMacro(node, code, result)
      return
    }
    ts.forEachChild(node, walk)
  }
  walk(sf)
  return result
}

function buildGenericParamPrefix(genericAttr: string | true | undefined): string {
  if (typeof genericAttr !== 'string' || !genericAttr.trim()) return ''
  return genericAttr
    .split(',')
    .map(part => {
      const trimmed = part.trim()
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx !== -1) {
        const left = trimmed.slice(0, eqIdx).trim().split(/\s+/)[0]
        return `type ${left} = ${trimmed.slice(eqIdx + 1).trim()}`
      }
      const extIdx = trimmed.indexOf(' extends ')
      if (extIdx !== -1) {
        return `type ${trimmed.slice(0, extIdx).trim()} = ${trimmed.slice(extIdx + ' extends '.length).trim()}`
      }
      return `type ${trimmed} = unknown`
    })
    .join('\n')
}

function buildSetupVirtualTs(
  normalScript: string,
  setup: SetupAnalysis,
  genericAttr: string | true | undefined
): string {
  const lines: string[] = []
  if (normalScript.trim()) lines.push(normalScript.replace(/\bexport\s+default\b/, 'const __imd_normal_default ='))
  lines.push(...setup.retainedDecls)
  const genericDecls = buildGenericParamPrefix(genericAttr)
  if (genericDecls) lines.push(genericDecls)

  const metaFields: string[] = ["kind: 'setup'"]
  if (setup.propsTypeText) metaFields.push(`props: ${setup.propsTypeText}`)
  if (setup.slotsTypeText) metaFields.push(`slots: ${setup.slotsTypeText}`)
  if (setup.emitsTypeText) metaFields.push(`emits: ${setup.emitsTypeText}`)
  if (setup.models.length > 0) {
    const modelEntries = setup.models.map(m => `${JSON.stringify(m.propName)}: ${m.typeText ?? 'unknown'}`)
    metaFields.push(`models: { ${modelEntries.join('; ')} }`)
  }
  lines.push(`export interface __IMD_SFC_Meta { ${metaFields.join('; ')} }`)
  lines.push('declare const __imd_component: { readonly __imd_sfc__: __IMD_SFC_Meta }')
  lines.push('export default __imd_component')
  return lines.join('\n')
}

function buildOptionsVirtualTs(normalScript: string): string {
  const rewritten = normalScript.replace(/\bexport\s+default\b/, 'const __imd_default_export =')
  if (rewritten === normalScript) {
    return [
      normalScript,
      "export interface __IMD_SFC_Meta { kind: 'empty' }",
      'declare const __imd_component: { readonly __imd_sfc__: __IMD_SFC_Meta }',
      'export default __imd_component'
    ].join('\n')
  }
  return [
    rewritten,
    "export interface __IMD_SFC_Meta { kind: 'options'; component: typeof __imd_default_export }",
    'declare const __imd_component: { readonly __imd_sfc__: __IMD_SFC_Meta }',
    'export default __imd_component'
  ].join('\n')
}

function validateScriptBlocks(blocks: readonly (SfcBlock | undefined)[]): string[] {
  const reasons: string[] = []
  for (const script of blocks) {
    if (!script) continue
    if (script.attrs.src !== undefined) {
      reasons.push('External <script src="..."> is not supported for static contract extraction.')
    }
    const lang = typeof script.attrs.lang === 'string' ? script.attrs.lang.toLowerCase() : ''
    if (!SUPPORTED_SCRIPT_LANGS.has(lang)) {
      reasons.push(`Unsupported <script lang="${lang}"> in Vue SFC.`)
    }
  }
  return reasons
}

function analyzeTemplateBlock(templateBlock: SfcBlock | undefined) {
  const empty = { hasDefaultSlot: false, namedSlots: [] as string[], hasDynamicSlot: false }
  if (!templateBlock) return { slots: empty, unavailableReason: undefined }
  if (templateBlock.attrs.src !== undefined) {
    return { slots: empty, unavailableReason: 'External <template src="..."> cannot be statically scanned for <slot>.' }
  }
  if (typeof templateBlock.attrs.lang === 'string' && templateBlock.attrs.lang.toLowerCase() !== 'html') {
    return {
      slots: empty,
      unavailableReason: `Non-HTML <template lang="${templateBlock.attrs.lang}"> cannot be statically scanned for <slot>.`
    }
  }
  return { slots: scanTemplateSlots(templateBlock.content), unavailableReason: undefined }
}

export function parseVueSfc(source: string, file: string): ParsedSfc {
  const blocks = extractTopLevelBlocks(source)
  const templateBlock = blocks.find(b => b.tag === 'template')
  const setupBlock = blocks.find(b => b.tag === 'script' && b.attrs.setup !== undefined)
  const normalBlock = blocks.find(b => b.tag === 'script' && b.attrs.setup === undefined)

  const unavailableReasons = validateScriptBlocks([normalBlock, setupBlock])
  const { slots: templateSlots, unavailableReason: templateUnavailableReason } = analyzeTemplateBlock(templateBlock)
  const primaryScript = setupBlock ?? normalBlock
  const scriptLang = typeof primaryScript?.attrs.lang === 'string' ? primaryScript.attrs.lang.toLowerCase() : 'js'

  const base = {
    file,
    hasScript: Boolean(primaryScript),
    hasScriptSetup: Boolean(setupBlock),
    scriptLang,
    hasTemplate: Boolean(templateBlock),
    templateHasDefaultSlot: templateSlots.hasDefaultSlot,
    templateNamedSlots: templateSlots.namedSlots,
    templateHasDynamicSlot: templateSlots.hasDynamicSlot,
    unavailableReasons,
    templateUnavailableReason
  }

  if (setupBlock) {
    const setup = analyzeSetupScript(setupBlock.content, file)
    return {
      ...base,
      hasDefineSlots: Boolean(setup.slotsTypeText),
      defaults: setup.defaults,
      runtimeProps: setup.runtimeProps,
      runtimeEmits: setup.runtimeEmits,
      models: setup.models,
      jsDocComment: setup.jsDocComment,
      virtualTs: buildSetupVirtualTs(normalBlock?.content ?? '', setup, setupBlock.attrs.generic)
    }
  }

  const normalCode = normalBlock?.content ?? ''
  const firstToken = normalCode.search(/\S/)
  return {
    ...base,
    hasDefineSlots: false,
    defaults: {},
    runtimeEmits: [],
    models: [],
    jsDocComment: normalBlock && firstToken >= 0 ? getLeadingJsDocComment(normalCode, firstToken) : undefined,
    virtualTs: buildOptionsVirtualTs(normalCode)
  }
}
