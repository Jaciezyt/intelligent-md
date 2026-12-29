import ts from 'typescript'
import { readComponentAnnotationsFromComment } from './jsdoc.ts'
import type { ParsedSfc } from './sfc.ts'
import { runtimeTypeNamesToShape } from './shape.ts'
import {
  ALWAYS_SKIPPED_PROPS,
  type InspectResult,
  type InspectTarget,
  type RawEvent,
  type RawProp,
  type SlotInfo
} from './inspect-types.ts'
import { collectVueEmitSignatures, inspectVueComponent } from './inspect-vue.ts'

function inspectSfcSlots(sfc: ParsedSfc, slotsProp: ts.Symbol | undefined, checker: ts.TypeChecker): SlotInfo {
  if (slotsProp) {
    const keys = checker.getTypeOfSymbol(slotsProp).getProperties().map(p => p.name)
    return { kind: keys.includes('default') ? 'blocks' : 'none', source: 'type', named: keys.filter(k => k !== 'default') }
  }
  if (sfc.templateUnavailableReason) {
    return { kind: 'indeterminate', source: 'indeterminate', named: [], reason: sfc.templateUnavailableReason }
  }
  if (sfc.templateHasDynamicSlot) {
    return { kind: 'indeterminate', source: 'indeterminate', named: sfc.templateNamedSlots, reason: 'Dynamic <slot :name="..."> cannot be statically analyzed.' }
  }
  if (sfc.hasTemplate) {
    return { kind: sfc.templateHasDefaultSlot ? 'blocks' : 'none', source: 'template', named: sfc.templateNamedSlots }
  }
  return { kind: 'indeterminate', source: 'indeterminate', named: [], reason: 'Vue SFC has neither <template> nor defineSlots<...>().' }
}

function inspectSfcEmitsType(emitsType: ts.Type, checker: ts.TypeChecker, events: Map<string, RawEvent>) {
  collectVueEmitSignatures(emitsType, checker, events)
  for (const prop of emitsType.getProperties()) {
    const tupleType = checker.getTypeOfSymbol(prop)
    const args = checker.isTupleType(tupleType) ? checker.getTypeArguments(tupleType as ts.TypeReference) : []
    events.set(prop.name, {
      targetName: prop.name,
      payloadType: args[0],
      isVoid: args.length === 0,
      modelProp: prop.name.startsWith('update:') ? prop.name.slice('update:'.length) : undefined
    })
  }
}

function collectSfcSetupProps(
  sfcMetaType: ts.Type,
  sfc: ParsedSfc,
  checker: ts.TypeChecker,
  props: Map<string, RawProp>
): string | undefined {
  const propsSym = sfcMetaType.getProperty('props')
  if (propsSym) {
    const propsType = checker.getTypeOfSymbol(propsSym)
    if (propsType.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
      return `defineProps<...>() in "${sfc.file}" resolved to "${checker.typeToString(propsType)}".`
    }
    for (const sym of propsType.getProperties()) {
      if (ALWAYS_SKIPPED_PROPS.has(sym.name)) continue
      props.set(sym.name, {
        name: sym.name,
        type: checker.getTypeOfSymbol(sym),
        optional: Boolean(sym.flags & ts.SymbolFlags.Optional),
        defaultValue: sfc.defaults[sym.name],
        symbol: sym
      })
    }
    return undefined
  }
  if (!sfc.runtimeProps) return undefined
  for (const [name, desc] of Object.entries(sfc.runtimeProps)) {
    if (ALWAYS_SKIPPED_PROPS.has(name)) continue
    const shape = runtimeTypeNamesToShape(desc.typeNames)
    props.set(name, {
      name,
      runtimeShape: shape,
      optional: !desc.required,
      defaultValue: desc.defaultValue,
      unsupportedReason: shape ? undefined : `runtime Vue prop type (${desc.typeNames.join(' | ') || 'untyped'}) cannot be converted to Shape`
    })
  }
  return undefined
}

function collectSfcSetupModels(
  sfcMetaType: ts.Type,
  sfc: ParsedSfc,
  checker: ts.TypeChecker,
  props: Map<string, RawProp>,
  events: Map<string, RawEvent>
) {
  const modelsSym = sfcMetaType.getProperty('models')
  const modelsType = modelsSym ? checker.getTypeOfSymbol(modelsSym) : undefined
  for (const model of sfc.models) {
    const mSym = modelsType?.getProperty(model.propName)
    const mType = mSym ? checker.getTypeOfSymbol(mSym) : undefined
    props.set(model.propName, {
      name: model.propName,
      type: mType,
      optional: !model.required,
      defaultValue: model.defaultValue,
      symbol: mSym
    })
    events.set(`update:${model.propName}`, {
      targetName: `update:${model.propName}`,
      payloadType: mType,
      modelProp: model.propName
    })
  }
}

function findDefaultExportDecl(compSym: ts.Symbol | undefined): ts.Declaration | undefined {
  const sf = compSym?.declarations?.[0]?.getSourceFile()
  if (!sf) return undefined
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue
    const found = stmt.declarationList.declarations.find(
      d => ts.isIdentifier(d.name) && d.name.text === '__imd_default_export'
    )
    if (found) return found
  }
  return undefined
}

function inspectOptionsSfc(
  sfcMetaType: ts.Type,
  sfc: ParsedSfc,
  checker: ts.TypeChecker,
  target: InspectTarget,
  slots: SlotInfo
): InspectResult {
  const compSym = sfcMetaType.getProperty('component')
  const compDecl = findDefaultExportDecl(compSym)
  const base = compSym
    ? inspectVueComponent(checker.getTypeOfSymbol(compSym), checker, { ...target, decl: compDecl, sourceFile: sfc.file })
    : undefined
  if (!base) {
    return {
      ok: false,
      code: 'SFC_UNAVAILABLE',
      sourceFile: sfc.file,
      reason: `Default export of Vue SFC "${sfc.file}" is not a typed Vue component.`,
      hint: 'Wrap the export with `defineComponent(...)` or switch to `<script setup lang="ts">`.'
    }
  }
  const annotations = readComponentAnnotationsFromComment(sfc.jsDocComment, target, target.diagnostics)
  return {
    ok: true,
    blueprint: {
      ...base,
      framework: 'vue-sfc',
      sourceFile: sfc.file,
      slots: slots.kind !== 'indeterminate' ? slots : base.slots,
      annotations: { ...base.annotations, ...annotations }
    }
  }
}

export function inspectVueSfc(
  sfcMetaType: ts.Type,
  sfc: ParsedSfc,
  checker: ts.TypeChecker,
  target: InspectTarget
): InspectResult {
  if (sfc.unavailableReasons.length > 0) {
    return {
      ok: false,
      code: 'SFC_UNAVAILABLE',
      sourceFile: sfc.file,
      reason: sfc.unavailableReasons.join(' '),
      hint: 'Provide `contract` explicitly or use inline <script setup lang="ts">.'
    }
  }
  const kindSym = sfcMetaType.getProperty('kind')
  const kindType = kindSym ? checker.getTypeOfSymbol(kindSym) : undefined
  const slots = inspectSfcSlots(sfc, sfcMetaType.getProperty('slots'), checker)
  if (kindType?.isStringLiteral() && kindType.value === 'options') {
    return inspectOptionsSfc(sfcMetaType, sfc, checker, target, slots)
  }

  const annotations = readComponentAnnotationsFromComment(sfc.jsDocComment, target, target.diagnostics)
  const props = new Map<string, RawProp>()
  const events = new Map<string, RawEvent>()
  const propsError = collectSfcSetupProps(sfcMetaType, sfc, checker, props)
  if (propsError) {
    return {
      ok: false,
      code: 'SFC_UNAVAILABLE',
      sourceFile: sfc.file,
      reason: propsError,
      hint: 'Ensure imported prop types resolve cleanly or provide `contract` explicitly.'
    }
  }
  const emitsSym = sfcMetaType.getProperty('emits')
  if (emitsSym) inspectSfcEmitsType(checker.getTypeOfSymbol(emitsSym), checker, events)
  for (const name of sfc.runtimeEmits) {
    if (!events.has(name)) {
      events.set(name, { targetName: name, modelProp: name.startsWith('update:') ? name.slice('update:'.length) : undefined })
    }
  }
  collectSfcSetupModels(sfcMetaType, sfc, checker, props, events)
  return { ok: true, blueprint: { framework: 'vue-sfc', sourceFile: sfc.file, props, events, slots, annotations } }
}
