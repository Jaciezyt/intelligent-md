import type { ComponentContract, DiagnosticEvent } from '@intelligent-md/core'
import { register, type Binding, type ComponentRegistry } from './registration.ts'
import { openSession, type OpenOptions, type Session } from './session.ts'

export type { Binding, ComponentRegistry, Registration } from './registration.ts'
export type { InstanceContext, NodeInfo, OpenOptions, Session, Snapshot } from './session.ts'

export type Runtime = {
  readonly contracts: readonly ComponentContract[]
  open(options: OpenOptions): Session
  replaceComponents(next: ComponentRegistry): void
}

export function createIntelligentMD({ components, onDiagnostic }: {
  components: ComponentRegistry
  onDiagnostic?: (event: DiagnosticEvent) => void
}): Runtime {
  let table = register(components)
  const contracts = Object.freeze(Array.from(table.values(), b => b.contract))
  const sessions = new Set<() => void>()
  function binding(name: string): Binding {
    const entry = table.get(name)
    if (!entry) throw new RangeError(`Unknown component: ${name}`)
    return entry
  }
  return Object.freeze({
    contracts,
    open(options: OpenOptions) {
      const { session, refresh } = openSession(options, contracts, binding, () => sessions.delete(refresh), onDiagnostic)
      sessions.add(refresh)
      return session
    },
    replaceComponents(next: ComponentRegistry) {
      const candidate = register(next, table)
      if (Array.from(candidate).every(([name, entry]) => entry === table.get(name))) return
      table = candidate
      for (const refresh of [...sessions]) refresh()
    }
  })
}
