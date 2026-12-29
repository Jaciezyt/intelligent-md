import type ts from 'typescript'
import { isKey, type Shape } from '@intelligent-md/core'
import type { ComponentBlueprint, RawEvent } from './inspect.ts'
import { convertType, sameShapeDomain, type ShapeContext } from './shape.ts'
import type { ResolvedCompilerOptions } from './types.ts'

export type RegistrationHints = {
  propsMap: Record<string, string>
  eventsMap: Record<string, string>
  encodeExprs: Record<string, ts.Expression>
  decodeExprs: Record<string, ts.Expression>
}

export const EMPTY_HINTS: RegistrationHints = {
  propsMap: {},
  eventsMap: {},
  encodeExprs: {},
  decodeExprs: {}
}

export function invertMap(map: Record<string, string>): Map<string, string> {
  const out = new Map<string, string>()
  for (const [logical, target] of Object.entries(map)) out.set(target, logical)
  return out
}

export function resolveConverterInputType(expr: ts.Expression, checker: ts.TypeChecker): ts.Type | undefined {
  const param = checker.getTypeAtLocation(expr).getCallSignatures()[0]?.getParameters()[0]
  return param ? checker.getTypeOfSymbol(param) : undefined
}

function resolveConverterReturnType(expr: ts.Expression, checker: ts.TypeChecker): ts.Type | undefined {
  return checker.getTypeAtLocation(expr).getCallSignatures()[0]?.getReturnType()
}

function stripModelModifiers(shape: Shape): Shape {
  const copy = { ...shape }
  delete copy.required
  delete copy.default
  return copy
}

function findMatchingEvent(events: Map<string, RawEvent>, targetName: string): RawEvent | undefined {
  if (events.has(targetName)) return events.get(targetName)
  if (!targetName.startsWith('on') && targetName.length > 0) {
    const reactName = 'on' + targetName[0].toUpperCase() + targetName.slice(1)
    if (events.has(reactName)) return events.get(reactName)
  }
  if (/^on[A-Z]/.test(targetName)) {
    const bare = targetName[2].toLowerCase() + targetName.slice(3)
    if (events.has(bare)) return events.get(bare)
  }
  return undefined
}

type EventBuildState = {
  blueprint: ComponentBlueprint
  props: Record<string, Shape>
  hints: RegistrationHints
  reverseProps: Map<string, string>
  shapeCtx: ShapeContext
  options: ResolvedCompilerOptions
  events: Record<string, Shape>
  inferredEventMap: Record<string, string>
  model?: { prop: string; event: string }
}

function resolveDecodedEvent(state: EventBuildState, logicalEvent: string, decodeExpr: ts.Expression) {
  const { shapeCtx } = state
  const retType = resolveConverterReturnType(decodeExpr, shapeCtx.checker)
  const converted = retType ? convertType(retType, shapeCtx, `events.${logicalEvent}`) : undefined
  if (!converted || !converted.ok) {
    shapeCtx.diagnostics.push({
      code: 'CONVERTER_UNTYPED',
      level: 'warning',
      component: shapeCtx.component,
      field: logicalEvent,
      file: shapeCtx.file,
      message: `Cannot infer event "${logicalEvent}" shape from \`decode.${logicalEvent}\`: ${converted?.reason ?? 'untyped return value'}.`
    })
    return
  }
  state.events[logicalEvent] = converted.shape
}

function applyRawExplicitEvent(state: EventBuildState, logicalEvent: string, rawEvent: RawEvent) {
  const { props, reverseProps, shapeCtx, options } = state
  if (rawEvent.modelProp) {
    const logicalProp = reverseProps.get(rawEvent.modelProp) ?? rawEvent.modelProp
    if (Object.hasOwn(props, logicalProp)) {
      state.events[logicalEvent] = stripModelModifiers(props[logicalProp])
      if (!state.model) state.model = { prop: logicalProp, event: logicalEvent }
      return
    }
  }
  if (rawEvent.isVoid) {
    state.events[logicalEvent] = { type: 'object', fields: {} }
    return
  }
  if (!rawEvent.payloadType) return
  const converted = convertType(rawEvent.payloadType, shapeCtx, `events.${logicalEvent}`)
  if (converted.ok) {
    state.events[logicalEvent] = converted.shape
    return
  }
  if (options.warnPartial) {
    shapeCtx.diagnostics.push({
      code: 'EVENT_NOT_SERIALIZABLE',
      level: 'warning',
      component: shapeCtx.component,
      field: logicalEvent,
      file: shapeCtx.file,
      message: `Event "${logicalEvent}" payload has ${converted.reason} and cannot be serialized to JSON.`,
      hint: `Add a typed \`decode.${logicalEvent}\` converter or provide \`contract\` explicitly.`
    })
  }
}

function resolveExplicitEvent(state: EventBuildState, logicalEvent: string) {
  const { hints, blueprint } = state
  if (hints.decodeExprs[logicalEvent]) {
    resolveDecodedEvent(state, logicalEvent, hints.decodeExprs[logicalEvent])
    return
  }
  if (logicalEvent === 'press') {
    state.events.press = { type: 'object', fields: {} }
    return
  }
  const rawEvent = findMatchingEvent(blueprint.events, hints.eventsMap[logicalEvent] ?? logicalEvent)
  if (rawEvent) applyRawExplicitEvent(state, logicalEvent, rawEvent)
}

function tryWireAutoModel(state: EventBuildState, rawEvent: RawEvent): boolean {
  const { props, hints, reverseProps, shapeCtx, options } = state
  if (!rawEvent.modelProp) return false
  const logicalProp = reverseProps.get(rawEvent.modelProp) ?? rawEvent.modelProp
  const propShape = props[logicalProp]
  if (!propShape) return false

  const mappedEntry = Object.entries(hints.eventsMap).find(([, t]) => t === rawEvent.targetName)
  const logicalEvent = mappedEntry?.[0] ?? 'change'
  if (state.events[logicalEvent]) {
    if (sameShapeDomain(propShape, state.events[logicalEvent])) {
      state.model = { prop: logicalProp, event: logicalEvent }
    }
    return true
  }

  let eventShape: Shape
  if (rawEvent.payloadType) {
    const converted = convertType(rawEvent.payloadType, shapeCtx, `events.${logicalEvent}`)
    if (!converted.ok) {
      if (options.warnPartial) {
        shapeCtx.diagnostics.push({
          code: 'EVENT_NOT_SERIALIZABLE',
          level: 'warning',
          component: shapeCtx.component,
          field: rawEvent.targetName,
          file: shapeCtx.file,
          message: `Callback "${rawEvent.targetName}" receives ${converted.reason}; two-way \`model\` was not auto-wired.`,
          hint: 'Provide a typed `decode.change` converter (or explicit `contract`) to enable `bind`.'
        })
      }
      return false
    }
    if (!sameShapeDomain(propShape, converted.shape)) return false
    eventShape = converted.shape
  } else {
    eventShape = stripModelModifiers(propShape)
  }

  state.events[logicalEvent] = eventShape
  state.model = { prop: logicalProp, event: logicalEvent }
  const defaultReactName = 'on' + logicalEvent[0].toUpperCase() + logicalEvent.slice(1)
  if (!Object.hasOwn(hints.eventsMap, logicalEvent) && rawEvent.targetName !== logicalEvent && rawEvent.targetName !== defaultReactName) {
    state.inferredEventMap[logicalEvent] = rawEvent.targetName
  }
  return true
}

export function buildEventsAndModel(
  blueprint: ComponentBlueprint,
  props: Record<string, Shape>,
  hints: RegistrationHints,
  shapeCtx: ShapeContext,
  options: ResolvedCompilerOptions
) {
  const state: EventBuildState = {
    blueprint,
    props,
    hints,
    reverseProps: invertMap(hints.propsMap),
    shapeCtx,
    options,
    events: {},
    inferredEventMap: {}
  }

  const explicitNames = new Set([...Object.keys(hints.eventsMap), ...Object.keys(hints.decodeExprs)])
  for (const name of explicitNames) {
    if (isKey(name)) resolveExplicitEvent(state, name)
  }

  if (!state.model) {
    for (const rawEvent of blueprint.events.values()) {
      if (tryWireAutoModel(state, rawEvent)) break
    }
  }

  if (!state.model && state.events.change) {
    for (const candidate of ['modelValue', 'value', 'checked', 'pressed']) {
      if (props[candidate] && sameShapeDomain(props[candidate], state.events.change)) {
        state.model = { prop: candidate, event: 'change' }
        break
      }
    }
  }

  return {
    events: Object.keys(state.events).length > 0 ? state.events : undefined,
    model: state.model,
    inferredEventMap: Object.keys(state.inferredEventMap).length > 0 ? state.inferredEventMap : undefined
  }
}
