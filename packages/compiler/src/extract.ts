import type ts from 'typescript'
import { createCatalog, isKey, kebab, type ComponentContract, type Shape } from '@intelligent-md/core'
import {
  buildEventsAndModel,
  invertMap,
  resolveConverterInputType,
  type RegistrationHints
} from './extract-events.ts'
import type { ComponentBlueprint, RawProp } from './inspect.ts'
import { readPropAnnotations } from './jsdoc.ts'
import { applyPropAnnotations, attachDefault, convertType, type ShapeContext } from './shape.ts'
import type {
  ExtractComponentResult,
  ExtractDiagnostic,
  LogicalContract,
  ResolvedCompilerOptions
} from './types.ts'

export { EMPTY_HINTS, type RegistrationHints } from './extract-events.ts'

const RESERVED_PROP_ALIASES = new Set(['id', 'bind', 'action', 'args'])

type PropResolution = { shape: Shape; hasUndefined: boolean } | undefined

function resolveSinglePropShape(
  raw: RawProp,
  logicalName: string,
  hints: RegistrationHints,
  shapeCtx: ShapeContext,
  options: ResolvedCompilerOptions
): PropResolution {
  const { checker, file, component, diagnostics } = shapeCtx
  if (hints.encodeExprs[logicalName]) {
    const inputType = resolveConverterInputType(hints.encodeExprs[logicalName], checker)
    const converted = inputType ? convertType(inputType, shapeCtx, logicalName) : undefined
    if (!converted || !converted.ok) {
      diagnostics.push({
        code: 'CONVERTER_UNTYPED',
        level: 'warning',
        component,
        field: logicalName,
        file,
        message: `Skipped prop "${logicalName}": \`encode.${logicalName}\` ${converted ? 'parameter has ' + converted.reason : 'has no typed parameter'}.`,
        hint: `Annotate the parameter type of \`encode.${logicalName}\` or provide \`contract\` explicitly.`
      })
      return undefined
    }
    return { shape: converted.shape, hasUndefined: raw.optional || converted.hasUndefined }
  }
  if (raw.runtimeShape) return { shape: raw.runtimeShape, hasUndefined: raw.optional }
  if (raw.type) {
    const converted = convertType(raw.type, shapeCtx, logicalName)
    if (converted.ok) return { shape: converted.shape, hasUndefined: raw.optional || converted.hasUndefined }
    if (options.warnPartial) {
      diagnostics.push({
        code: 'UNSUPPORTED_PROP_TYPE',
        level: 'warning',
        component,
        field: logicalName,
        file,
        message: `Skipped prop "${logicalName}": ${converted.reason}.`,
        hint: 'Add `@imd-ignore` to silence or provide `contract` explicitly.'
      })
    }
    return undefined
  }
  if (options.warnPartial) {
    diagnostics.push({
      code: 'UNSUPPORTED_PROP_TYPE',
      level: 'warning',
      component,
      field: logicalName,
      file,
      message: `Skipped prop "${logicalName}": ${raw.unsupportedReason ?? 'untyped prop'}.`
    })
  }
  return undefined
}

function validateLogicalPropName(
  logicalName: string,
  rawName: string,
  usedAliases: Set<string>,
  shapeCtx: ShapeContext,
  options: ResolvedCompilerOptions
): string | undefined {
  const { file, component, diagnostics } = shapeCtx
  if (!isKey(logicalName)) {
    if (options.warnPartial) {
      diagnostics.push({
        code: 'UNSUPPORTED_PROP_TYPE',
        level: 'warning',
        component,
        field: logicalName,
        file,
        message: `Skipped prop "${logicalName}" because its name is not a valid contract key.`
      })
    }
    return undefined
  }
  const alias = kebab(logicalName)
  if (RESERVED_PROP_ALIASES.has(alias)) {
    if (options.warnPartial) {
      diagnostics.push({
        code: 'RESERVED_PROP_SKIPPED',
        level: 'warning',
        component,
        field: logicalName,
        file,
        message: `Skipped prop "${logicalName}" because "${alias}" is reserved by intelligent-md runtime.`,
        hint: `Map it via \`props: { logicalName: "${rawName}" }\` if you want to expose it.`
      })
    }
    return undefined
  }
  if (usedAliases.has(alias)) {
    if (options.warnPartial) {
      diagnostics.push({
        code: 'DUPLICATE_PROP_ALIAS',
        level: 'warning',
        component,
        field: logicalName,
        file,
        message: `Skipped prop "${logicalName}" because kebab-case alias "${alias}" collides with another prop.`
      })
    }
    return undefined
  }
  return alias
}

function addMappedFallbackProps(
  props: Record<string, Shape>,
  usedAliases: Set<string>,
  hints: RegistrationHints,
  shapeCtx: ShapeContext
) {
  for (const [logicalName, targetName] of Object.entries(hints.propsMap)) {
    if (Object.hasOwn(props, logicalName) || !isKey(logicalName)) continue
    const alias = kebab(logicalName)
    if (RESERVED_PROP_ALIASES.has(alias) || usedAliases.has(alias)) continue
    const encodeExpr = hints.encodeExprs[logicalName]
    if (encodeExpr) {
      const inputType = resolveConverterInputType(encodeExpr, shapeCtx.checker)
      const converted = inputType ? convertType(inputType, shapeCtx, logicalName) : undefined
      if (converted?.ok) {
        usedAliases.add(alias)
        props[logicalName] = converted.shape
        continue
      }
    }
    if (targetName.startsWith('aria-') || targetName.startsWith('data-')) {
      usedAliases.add(alias)
      props[logicalName] = { type: 'string' }
    }
  }
}

function buildProps(
  blueprint: ComponentBlueprint,
  hints: RegistrationHints,
  shapeCtx: ShapeContext,
  options: ResolvedCompilerOptions
): Record<string, Shape> {
  const props: Record<string, Shape> = {}
  const usedAliases = new Set<string>()
  const reverseProps = invertMap(hints.propsMap)
  const { checker, file, component, diagnostics } = shapeCtx

  for (const raw of blueprint.props.values()) {
    const logicalName = reverseProps.get(raw.name) ?? raw.name
    const ann = raw.symbol
      ? readPropAnnotations(raw.symbol, checker, { file, component, field: logicalName }, diagnostics)
      : { ignore: false, integer: false }
    if (ann.ignore) continue

    const alias = validateLogicalPropName(logicalName, raw.name, usedAliases, shapeCtx, options)
    if (!alias) continue

    const resolved = resolveSinglePropShape(raw, logicalName, hints, shapeCtx, options)
    if (!resolved) continue

    let shape = applyPropAnnotations(resolved.shape, ann, { file, component, field: logicalName }, diagnostics)
    if (!resolved.hasUndefined && raw.defaultValue === undefined) shape = { ...shape, required: true }
    shape = attachDefault(shape, raw.defaultValue)
    usedAliases.add(alias)
    props[logicalName] = shape
  }

  addMappedFallbackProps(props, usedAliases, hints, shapeCtx)
  return props
}

function resolveContent(
  blueprint: ComponentBlueprint,
  shapeCtx: ShapeContext,
  options: ResolvedCompilerOptions
): ComponentContract['content'] {
  if (blueprint.annotations.content) return blueprint.annotations.content
  const { slots } = blueprint
  const { component, file, diagnostics } = shapeCtx
  if (slots.named.length > 0 && options.warnPartial) {
    diagnostics.push({
      code: 'NAMED_SLOTS_IGNORED',
      level: 'warning',
      component,
      file,
      message: `Component "${component}" declares named slot(s) (${slots.named.join(', ')}), which intelligent-md does not support; only the default slot is used.`
    })
  }
  if (slots.kind === 'indeterminate') {
    diagnostics.push({
      code: 'SLOTS_INDETERMINATE',
      level: 'warning',
      component,
      file,
      message: `Could not statically determine slot/children support for "${component}" (${slots.reason ?? 'unknown slots'}); defaulting \`content\` to "${options.defaultContent}".`,
      hint: 'Add `@imd-content none | inline | blocks` JSDoc on the component, declare `defineSlots`, or provide `contract` explicitly.'
    })
    return options.defaultContent
  }
  if (slots.source === 'html-attrs' && options.warnPartial) {
    diagnostics.push({
      code: 'SLOTS_INDETERMINATE',
      level: 'info',
      component,
      file,
      message: `Inferred \`content: "${slots.kind}"\` for "${component}" from inherited React HTMLAttributes.children.`,
      hint: 'If this component does not accept children or only accepts inline text, add `@imd-content none` / `@imd-content inline` or provide `contract` explicitly.'
    })
  }
  return slots.kind
}

export type BuildContractRequest = {
  component: string
  blueprint: ComponentBlueprint
  file: string
  checker: ts.TypeChecker
  hints: RegistrationHints
  options: ResolvedCompilerOptions
  diagnostics: ExtractDiagnostic[]
}

export function buildContractFromBlueprint(req: BuildContractRequest): ExtractComponentResult {
  const { component, blueprint, file, checker, hints, options, diagnostics } = req
  const shapeCtx: ShapeContext = { checker, file, component, diagnostics, warnPartial: options.warnPartial }
  const props = buildProps(blueprint, hints, shapeCtx, options)
  const content = resolveContent(blueprint, shapeCtx, options)
  const { events, model, inferredEventMap } = buildEventsAndModel(blueprint, props, hints, shapeCtx, options)

  const contract: LogicalContract = {
    content,
    props,
    ...(options.includeDescription && blueprint.annotations.description ? { description: blueprint.annotations.description } : {}),
    ...(model ? { model } : {}),
    ...(events ? { events } : {})
  }

  try {
    createCatalog([{ ...contract, name: component }])
  } catch (err) {
    diagnostics.push({
      code: 'CONTRACT_UNAVAILABLE',
      level: options.onUnavailable === 'error' ? 'error' : 'warning',
      component,
      file,
      message: `Generated contract for "${component}" failed validation: ${err instanceof Error ? err.message : String(err)}.`,
      hint: 'Provide `contract` explicitly.'
    })
    return { diagnostics }
  }

  return {
    registration: {
      name: component,
      contract,
      ...(inferredEventMap ? { events: inferredEventMap } : {}),
      sourceFile: blueprint.sourceFile
    },
    diagnostics
  }
}
