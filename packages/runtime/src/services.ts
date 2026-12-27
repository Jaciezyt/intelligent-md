import { assertShape, isKey, isJson, matches, type ComponentContract, type Json, type Shape } from '@intelligent-md/core'

// ES-only builds do not load lib.dom. Hosts with Web APIs keep their native signal type.
type Signal = typeof globalThis extends { AbortSignal: { prototype: infer S } } ? S : {
  aborted: boolean
  addEventListener(name: 'abort', fn: () => void): void
  removeEventListener(name: 'abort', fn: () => void): void
}
const host = globalThis as unknown as {
  AbortController: new () => { signal: Signal; abort(): void }
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(timer: unknown): void
}
type Run = (input: Json, options: { signal: Signal }) => Json | Promise<Json>
type TypedService = { input: Shape; output: Shape; run: Run }
type ServiceEntry = Run | TypedService
export type Services = Record<string, ServiceEntry>
export type Policy = {
  services?: Services
  authorize?: (service: string, component: string, documentId: string) => boolean
  timeoutMs?: number
  maxActive?: number
}
const serviceErrorCode = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/
export type ServiceCode = 'SERVICE_DENIED' | 'SERVICE_TIMEOUT' | 'INVALID_RESULT' | 'INVALID_INPUT' | 'SERVICE_FAILED' | (string & {})

type SchedulerState = {
  table: Map<string, ServiceEntry>
  requests: Map<() => void, () => boolean>
  timeoutMs: number
  maxActive: number
  active: number
  allows(contract: ComponentContract, doc: string, name: string): boolean
}

type ScopeContext = {
  state: SchedulerState
  groups: Map<string, () => void>
  canCall(name: string): boolean
  current(): boolean
  report(code: ServiceCode, field: string, resolve?: boolean): void
}

function buildServiceTable(services: Services, timeoutMs: number, maxActive: number): Map<string, ServiceEntry> {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647 || !Number.isSafeInteger(maxActive) || maxActive < 1) {
    throw new RangeError('Invalid service limits')
  }
  const table = new Map(Object.entries(services))
  for (const [name, entry] of table) {
    if (!name.split('.').every(isKey)) throw new TypeError('Invalid service name')
    if (typeof entry !== 'function') {
      if (typeof entry?.run !== 'function') throw new TypeError(`Invalid service: ${name}`)
      assertShape(entry.input, `services.${name}.input`)
      assertShape(entry.output, `services.${name}.output`)
    }
  }
  return table
}

function classifyFailure(timeout: boolean, error: unknown): ServiceCode {
  if (timeout) return 'SERVICE_TIMEOUT'
  const code = error instanceof Error ? error.message : ''
  const allowed = code.length <= 64 && code !== 'ACTION_FAILED' && serviceErrorCode.test(code)
  return allowed ? code : 'SERVICE_FAILED'
}

function isResultValid(result: unknown, typed?: TypedService, output?: Shape): result is Json {
  if (!isJson(result)) return false
  if (typed && !matches(typed.output, result)) return false
  if (output && !matches(output, result)) return false
  return true
}

async function runRequest(
  ctx: ScopeContext,
  service: ServiceEntry,
  name: string,
  input: Json,
  opts: { signal: Signal; group: string; output?: Shape }
): Promise<Json> {
  const { state, groups, canCall, current, report } = ctx
  const typed = typeof service !== 'function' ? service : undefined
  const run = typeof service === 'function' ? service : service.run
  const controller = new host.AbortController()
  let rejectRequest!: (error: Error) => void
  const stopped = new Promise<never>((_, reject) => {
    rejectRequest = reject
  })
  let timeout = false
  const release = () => {
    state.requests.delete(cancel)
    groups.delete(opts.group)
    state.active--
    host.clearTimeout(timer)
    opts.signal.removeEventListener('abort', cancel)
  }
  const cancel = () => {
    if (groups.get(opts.group) !== cancel) return
    release()
    rejectRequest(new Error('CANCELLED'))
    controller.abort()
  }
  const timer = host.setTimeout(() => {
    timeout = true
    cancel()
  }, state.timeoutMs)
  opts.signal.addEventListener('abort', cancel)
  groups.set(opts.group, cancel)
  state.requests.set(cancel, () => canCall(name))
  state.active++
  try {
    const result = await Promise.race([stopped, Promise.resolve().then(() => {
      if (!canCall(name) || controller.signal.aborted) throw new Error('SERVICE_DENIED')
      return run(input, { signal: controller.signal })
    })])
    if (controller.signal.aborted || !current()) throw new Error('CANCELLED')
    if (!canCall(name)) throw new Error('SERVICE_DENIED')
    if (!isResultValid(result, typed, opts.output)) throw new Error('INVALID_RESULT')
    report('SERVICE_FAILED', opts.group, true)
    return result
  } catch (error) {
    if (!current() || (controller.signal.aborted && (!timeout || groups.has(opts.group)))) {
      throw new Error('CANCELLED', { cause: error })
    }
    const code = classifyFailure(timeout, error)
    report(code, opts.group)
    throw new Error(code, { cause: error })
  } finally {
    if (groups.get(opts.group) === cancel) release()
  }
}

function createScope(
  state: SchedulerState,
  contract: ComponentContract,
  doc: string,
  current: () => boolean,
  report: (code: ServiceCode, field: string, resolve?: boolean) => void
) {
  const groups = new Map<string, () => void>()
  const canCall = (name: string) => current() && state.allows(contract, doc, name)
  const ctx: ScopeContext = { state, groups, canCall, current, report }

  async function call(name: string, input: Json, { signal, group = name, output }: { signal: Signal; group?: string; output?: Shape }): Promise<Json> {
    const fail = (code: ServiceCode): never => {
      report(code, group)
      throw new Error(code)
    }
    if (!current() || signal.aborted) throw new Error('CANCELLED')
    const service = state.table.get(name)
    if (!service || !canCall(name)) return fail('SERVICE_DENIED')
    const typed = typeof service !== 'function' ? service : undefined
    if (!isJson(input) || (typed && !matches(typed.input, input))) return fail('INVALID_INPUT')
    groups.get(group)?.()
    if (state.active >= state.maxActive) return fail('SERVICE_DENIED')
    return runRequest(ctx, service, name, input, { signal, group, output })
  }

  return {
    canCall,
    call,
    close() {
      for (const cancel of groups.values()) cancel()
    }
  }
}

export function scheduler({ services = {}, authorize, timeoutMs = 10000, maxActive = 32 }: Policy) {
  const table = buildServiceTable(services, timeoutMs, maxActive)
  const allows = (contract: ComponentContract, doc: string, name: string) => {
    if (!contract.services?.includes(name) || !table.has(name)) return false
    try {
      return !authorize || authorize(name, contract.name, doc) === true
    } catch {
      return false
    }
  }
  const state: SchedulerState = { table, requests: new Map(), timeoutMs, maxActive, active: 0, allows }

  return {
    allows,
    refresh() {
      for (const [cancel, allowed] of [...state.requests]) if (!allowed()) cancel()
    },
    scope(
      contract: ComponentContract,
      doc: string,
      current: () => boolean,
      report: (code: ServiceCode, field: string, resolve?: boolean) => void
    ) {
      return createScope(state, contract, doc, current, report)
    },
    active: () => state.active
  }
}
export type Scheduler = ReturnType<typeof scheduler>
