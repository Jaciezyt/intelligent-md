import { matches, type ComponentContract, type ComponentNode, type Diagnostic, type DocNode, type Json, type RangeInSource } from '@intelligent-md/core'
import type { ParseResult } from '@intelligent-md/parser'
import type { Binding } from './registration.ts'

export type NodeInfo = {
  key: string
  version: number
  available: boolean
  props: Record<string, Json>
  disabled: boolean
  streaming?: true
}
export type Control = {
  node: ComponentNode
  key: string
  path: string
  range: RangeInSource
  props: Record<string, Json>
  disabled: boolean
  accepts(value: Json): boolean
}

function inline(child: DocNode): boolean {
  switch (child.type) {
    case 'text': case 'inlineCode': case 'inlineMath': case 'break': return true
    case 'strong': case 'emphasis': case 'delete': return child.children.every(inline)
    default: return false
  }
}

function hasNumericProp(contract: ComponentContract, name: string) {
  const field = contract.props[name]
  return field?.type === 'number' || field?.type === 'integer'
}

function numericBound(contract: ComponentContract, props: Record<string, Json>, name: string): number | undefined {
  if (!hasNumericProp(contract, name)) return undefined
  const value = props[name]
  return typeof value === 'number' ? value : undefined
}

function matchesNumericConstraints(contract: ComponentContract, props: Record<string, Json>, value: number): boolean {
  const min = numericBound(contract, props, 'min')
  const max = numericBound(contract, props, 'max')
  const step = numericBound(contract, props, 'step')
  if (min !== undefined && max !== undefined && min >= max) return false
  if (min !== undefined && value < min) return false
  if (max !== undefined && value > max) return false
  if (step === undefined) return true
  if (step <= 0) return false
  // Allow decimal roundoff, not the library rounding a logical value onto the step grid.
  const ticks = (value - (min ?? 0)) / step
  return Number.isSafeInteger(Math.round(ticks)) && Math.abs(ticks - Math.round(ticks)) <= 1e-9
}

export function acceptsModelValue(contract: ComponentContract, props: Record<string, Json>, value: Json): boolean {
  if (!contract.model || !matches(contract.props[contract.model.prop], value)) return false
  const modelShape = contract.props[contract.model.prop]
  if (modelShape.type !== 'number' && modelShape.type !== 'integer') return true
  return typeof value === 'number' && matchesNumericConstraints(contract, props, value)
}

// Never descend into an inline slot, even for a well-formed nested tag.
export function indexControls(result: ParseResult, prefix: string, binding: (name: string) => Binding) {
  const controls = new Map<string, Control>()
  function walk(children: DocNode[], parent: string, owner = prefix) {
    children.forEach((node, i) => {
      const path = `${parent}.children[${i}]`
      if (node.type !== 'component') {
        if ('children' in node) walk(node.children, path, owner)
        return
      }
      const { contract } = binding(node.name)
      const range = result.ranges.get(path)!
      const key = node.id ? `${prefix}:id:${node.id}:${node.name}` : `${owner}:${range.start}:${node.name}`
      const props = { ...node.props }
      for (const [name, field] of Object.entries(contract.props)) {
        if (!Object.hasOwn(props, name) && field.default !== undefined) props[name] = field.default
      }
      // The parser drops invalid actions but retains the attribute ranges.
      const disabled = result.ranges.has(`${path}.action`) || result.ranges.has(`${path}.args`)
      controls.set(key, { node, key, path, range, props, disabled, accepts: value => acceptsModelValue(contract, props, value) })
      if (contract.content === 'blocks') walk(node.children, path, key)
      if (contract.content === 'inline' && node.children.length) {
        const [first] = node.children
        if (node.children.length !== 1 || first.type !== 'paragraph' || !first.children.every(inline)) {
          result.diagnostics.push({ code: 'INVALID_CONTENT', nodeKey: key, stage: 'validate', severity: 'error', range, recovery: 'text', message: 'Only a single non-interactive inline paragraph is supported' })
        }
      }
    })
  }
  walk(result.tree.children, 'root')
  return controls
}

function clampStreamingNumeric(contract: ComponentContract, props: Record<string, Json>, value: unknown) {
  if (!contract.model || typeof value !== 'number') return
  const min = numericBound(contract, props, 'min')
  const max = numericBound(contract, props, 'max')
  if (min !== undefined && max !== undefined && min >= max) return
  let next = value
  if (min !== undefined && next < min) next = min
  if (max !== undefined && next > max) next = max
  props[contract.model.prop] = next
}

function projectModelBinding(
  control: Control,
  contract: ComponentContract,
  props: Record<string, Json>,
  state: Record<string, Json>,
  issues: Map<string, Diagnostic>
): boolean {
  const { node, key, accepts } = control
  const { model } = contract
  const bind = node.bind
  if (model && bind && Object.hasOwn(state, bind) && (!node.streaming || accepts(state[bind]))) {
    props[model.prop] = state[bind]
  }
  if (!bind && !model) return true
  const value = model && props[model.prop]
  if (value !== undefined && accepts(value)) {
    if (bind && !node.streaming) state[bind] = value
    return true
  }
  if (node.streaming) {
    clampStreamingNumeric(contract, props, value)
    return true
  }
  issues.set(key, { nodeKey: key, range: control.range, code: 'INVALID_BINDING', stage: 'state', severity: 'error', recovery: 'disable', message: `${node.name} cannot represent the current value` })
  return false
}

export function project(control: Control, binding: Binding, state: Record<string, Json>, issues: Map<string, Diagnostic>): NodeInfo {
  const { node, key, disabled } = control
  const { version, component, contract } = binding
  const props = { ...control.props }
  let available = component !== null
  if (!available) {
    issues.set(key, { nodeKey: key, range: control.range, code: 'UNAVAILABLE_COMPONENT', stage: 'validate', severity: 'warning', recovery: 'text', message: `${node.name} has no view implementation` })
  } else {
    available = projectModelBinding(control, contract, props, state, issues)
  }
  return { key, version, available, props, disabled: disabled || !available, ...(node.streaming ? { streaming: true as const } : {}) }
}
