import { scheduler, type Policy } from './services.ts'
import { generatePrompt, type PromptOptions } from './prompt.ts'
export type { PromptOptions } from './prompt.ts'
export type { LayoutName } from './layouts.ts'
export type { Services, Policy } from './services.ts'
import type { ComponentContract, DiagnosticEvent } from '@intelligent-md/core'
import { register, type Binding, type ComponentRegistry } from './registration.ts'
import { openSession, type OpenOptions, type Session } from './session.ts'

export type { Binding, ComponentRegistry, Fallback, Registration } from './registration.ts'
export type { InstanceContext, NodeInfo, OpenOptions, PendingPlaceholder, Session, Snapshot } from './session.ts'

export type Runtime = {
  activeRequests(): number
  refreshPermissions(): void
  readonly contracts: readonly ComponentContract[]
  generatePrompt(options: PromptOptions): string
  open(options: OpenOptions): Session
  replaceComponents(next: ComponentRegistry): void
}

export function createIntelligentMD({ components = {}, layouts = true, onDiagnostic, ...policy }: Policy & {
  components?: ComponentRegistry
  layouts?: boolean
  onDiagnostic?: (event: DiagnosticEvent) => void
} = {}): Runtime {
  const services = scheduler(policy)
  let table = register(components, undefined, layouts)
  const contracts = Object.freeze(Array.from(table.values(), b => b.contract))
  const sessions = new Set<(bindingsChanged?: boolean) => void>()
  function binding(name: string): Binding {
    const entry = table.get(name)
    if (!entry) throw new RangeError(`Unknown component: ${name}`)
    return entry
  }
  return Object.freeze({
    contracts,
    generatePrompt(options: PromptOptions) { return generatePrompt(table, services, options) },
    activeRequests: services.active,
    refreshPermissions() {
      services.refresh()
      for (const refresh of [...sessions]) refresh()
    },
    open(options: OpenOptions) {
      const { session, refresh } = openSession({
        options,
        services,
        contracts,
        binding,
        remove: () => sessions.delete(refresh),
        onDiagnostic
      })
      sessions.add(refresh)
      return session
    },
    replaceComponents(next: ComponentRegistry) {
      const candidate = register(next, table, layouts)
      if (Array.from(candidate).every(([name, entry]) => entry === table.get(name))) return
      table = candidate
      // A view can use a registered control even when it has no node of its own.
      for (const refresh of [...sessions]) refresh(true)
    }
  })
}
