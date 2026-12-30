import type { Diagnostic, DiagnosticEvent } from '@intelligent-md/core'
import { equal, type Binding } from './registration.ts'
import { project, type Control, type NodeInfo } from './nodes.ts'
import { routeAction, type InstanceContext, type InstanceHost } from './instance.ts'
import { applyAlignedProps, extractNumericSpec, intersectNumericSpecs, type NumericConstraintSpec } from './numeric-binding.ts'

function applyPropPermissions(host: InstanceHost, control: Control, view: Binding, info: NodeInfo, issues: Map<string, Diagnostic>) {
  if (!info.available) return
  for (const [field, deps] of Object.entries(view.contract.requires?.props ?? {})) {
    if (!Object.hasOwn(info.props, field)) continue
    if (!deps.some(name => !host.services.allows(view.contract, host.documentId, name))) continue
    delete info.props[field]
    issues.set('dependency:' + control.key + ':' + field, {
      code: 'SERVICE_DENIED',
      stage: 'service',
      severity: 'warning',
      nodeKey: control.key,
      range: control.range,
      recovery: 'disable',
      message: `${control.node.name}.${field} is temporarily unavailable`
    })
    if (view.contract.props[field].required || view.contract.model?.prop === field) info.available = false
  }
}

function alignBoundNumericControls(host: InstanceHost, nodes: Record<string, NodeInfo>) {
  if (host.bindingFallback !== 'snap') return
  const groups = new Map<string, Array<{ view: Binding; info: NodeInfo; spec: NumericConstraintSpec | null }>>()
  for (const control of host.controls.values()) {
    const bind = control.node.bind
    if (!bind) continue
    const info = nodes[control.path]
    if (!info?.available) continue
    const view = host.binding(control.node.name)
    const spec = extractNumericSpec(view.contract, control.props)
    const list = groups.get(bind)
    if (list) list.push({ view, info, spec })
    else groups.set(bind, [{ view, info, spec }])
  }
  for (const entries of groups.values()) {
    if (entries.length < 2 || entries.some(e => !e.spec)) continue
    const domain = intersectNumericSpecs(entries.map(e => e.spec!))
    if (!domain) continue
    for (const { view, info } of entries) applyAlignedProps(view.contract, info.props, domain)
  }
}

export function projectNodes(host: InstanceHost, issues: Map<string, Diagnostic>) {
  const nodes: Record<string, NodeInfo> = {}
  const prior = new Map(Object.values(host.getNodes()).map(info => [info.key, info]))
  for (const control of host.controls.values()) {
    const view = host.binding(control.node.name)
    const info = nodes[control.path] = project(control, view, host.state, issues)
    applyPropPermissions(host, control, view, info, issues)
  }
  alignBoundNumericControls(host, nodes)
  // A button may precede its target. Route against this entire projection.
  for (const control of host.controls.values()) {
    const info = nodes[control.path]
    if (control.node.action) {
      info.disabled = !info.available || !routeAction(host, control, nodes)
      if (host.getPhase() === 'finished' && !host.targets.has(control.node.action.split('.')[0])) {
        issues.set('target:' + control.key, {
          code: 'UNKNOWN_TARGET',
          stage: 'action',
          severity: 'warning',
          nodeKey: control.key,
          range: control.range,
          recovery: 'disable',
          message: 'Action target does not exist'
        })
      }
    }
    const old = prior.get(control.key)
    nodes[control.path] = old && equal(old, info) ? old : info
    if (old && info.version === old.version && info.available) prior.delete(control.key)
  }
  return { nodes, staleKeys: [...prior.keys()] }
}

export function collectStale(host: InstanceHost, staleKeys: string[], issues: Map<string, Diagnostic>): InstanceContext[] {
  const stale: InstanceContext[] = []
  for (const key of staleKeys) {
    const ctx = host.live.get(key)
    if (ctx) stale.push(ctx)
    for (const [id, d] of host.reports) {
      if (d.nodeKey !== key) continue
      if (d.stage === 'render' || d.stage === 'service' || d.stage === 'action' || d.code === 'INVALID_EVENT') {
        host.reports.delete(id)
        issues.delete(id)
      }
    }
  }
  return stale
}

export function diffDiagnostics(
  documentId: string,
  revision: number,
  previous: Map<string, Diagnostic>,
  issues: Map<string, Diagnostic>
): DiagnosticEvent[] {
  const changes: DiagnosticEvent[] = []
  for (const [id, diagnostic] of previous) {
    if (!issues.has(id) || issues.get(id)?.code !== diagnostic.code) {
      changes.push({ documentId, revision, kind: 'resolved', diagnostic })
    }
  }
  for (const [id, diagnostic] of issues) {
    if (previous.get(id)?.code !== diagnostic.code) {
      changes.push({ documentId, revision, kind: 'added', diagnostic })
    }
  }
  return changes
}

export function reconcileControls(host: InstanceHost, next: Map<string, Control>) {
  for (const [key, control] of next) {
    const old = host.controls.get(key)
    if (!old) continue
    const model = host.binding(control.node.name).contract.model
    if (model && !control.node.bind && !old.node.streaming && Object.hasOwn(old.props, model.prop)) {
      control.props[model.prop] = old.props[model.prop]
    }
    // Connected listeners hold the original control, not its old tree path.
    next.set(key, Object.assign(old, control))
  }
  host.controls = next
  host.targets.clear()
  for (const c of next.values()) if (c.node.id) host.targets.set(c.node.id, c)
}
