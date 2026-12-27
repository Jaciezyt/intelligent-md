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
export type Services = Record<string, Run | { input: Shape; output: Shape; run: Run }>
export type Policy = {
  services?: Services
  authorize?: (service: string, component: string, documentId: string) => boolean
  timeoutMs?: number
  maxActive?: number
}
const serviceErrorCode = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/
export type ServiceCode = 'SERVICE_DENIED' | 'SERVICE_TIMEOUT' | 'INVALID_RESULT' | 'INVALID_INPUT' | 'SERVICE_FAILED' | (string & {})
export function scheduler({ services = {}, authorize, timeoutMs = 10000, maxActive = 32 }: Policy) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647 || !Number.isSafeInteger(maxActive) || maxActive < 1) throw new RangeError('Invalid service limits')
  const table = new Map(Object.entries(services))
  for (const [name, entry] of table) {
    if (!name.split('.').every(isKey)) throw new TypeError('Invalid service name')
    if (typeof entry !== 'function') {
      if (typeof entry?.run !== 'function') throw new TypeError(`Invalid service: ${name}`)
      assertShape(entry.input, `services.${name}.input`)
      assertShape(entry.output, `services.${name}.output`)
    }
  }
  let active = 0
  function allows(contract: ComponentContract, doc: string, name: string) {
    if (!contract.services?.includes(name) || !table.has(name)) return false
    try {
      return !authorize || authorize(name, contract.name, doc) === true
    } catch {
      return false
    }
  }
  const requests = new Map<() => void, () => boolean>()
  function refresh() {
    for (const [cancel, allowed] of [...requests]) if (!allowed()) cancel()
  }
  function scope(contract: ComponentContract, doc: string, current: () => boolean,
    report: (code: ServiceCode, field: string, resolve?: boolean) => void) {
    const groups = new Map<string, () => void>()
    const canCall = (name: string) => current() && allows(contract, doc, name)
    async function call(name: string, input: Json, { signal, group = name, output }: { signal: Signal; group?: string; output?: Shape }): Promise<Json> {
      const service = table.get(name)
      const fail = (code: ServiceCode): never => {
        report(code, group)
        throw new Error(code)
      }
      if (!current() || signal.aborted) throw new Error('CANCELLED')
      if (!service || !canCall(name)) return fail('SERVICE_DENIED')
      const typed = typeof service !== 'function' ? service : undefined
      if (!isJson(input) || (typed && !matches(typed.input, input))) return fail('INVALID_INPUT')
      groups.get(group)?.()
      if (active >= maxActive) return fail('SERVICE_DENIED')
      const controller = new host.AbortController()
      let rejectRequest!: (error: Error) => void
      const stopped = new Promise<never>((_, reject) => {
        rejectRequest = reject
      })
      let timeout = false
      const release = () => {
        requests.delete(cancel)
        groups.delete(group)
        active--
        host.clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
      }
      const cancel = () => {
        if (groups.get(group) !== cancel) return
        release()
        rejectRequest(new Error('CANCELLED'))
        controller.abort()
      }
      const timer = host.setTimeout(() => {
        timeout = true
        cancel()
      }, timeoutMs)
      signal.addEventListener('abort', cancel)
      groups.set(group, cancel)
      requests.set(cancel, () => canCall(name))
      active++
      const run = typeof service === 'function' ? service : service.run
      try {
        const result = await Promise.race([stopped, Promise.resolve().then(() => {
          if (!canCall(name) || controller.signal.aborted) throw new Error('SERVICE_DENIED')
          return run(input, { signal: controller.signal })
        })])
        if (controller.signal.aborted || !current()) throw new Error('CANCELLED')
        if (!canCall(name)) throw new Error('SERVICE_DENIED')
        if (!isJson(result) || (typed && !matches(typed.output, result)) || (output && !matches(output, result))) throw new Error('INVALID_RESULT')
        report('SERVICE_FAILED', group, true)
        return result
      } catch (error) {
        if (!current() || (controller.signal.aborted && (!timeout || groups.has(group)))) {
          throw new Error('CANCELLED', { cause: error })
        }
        const code = error instanceof Error ? error.message : ''
        const allowed = code.length <= 64 && code !== 'ACTION_FAILED' && serviceErrorCode.test(code)
        return fail(timeout ? 'SERVICE_TIMEOUT' : allowed ? code : 'SERVICE_FAILED')
      } finally {
        if (groups.get(group) === cancel) release()
      }
    }
    return { canCall, call, close() {
      for (const cancel of groups.values()) cancel()
    } }
  }
  return { allows, refresh, scope, active: () => active }
}
export type Scheduler = ReturnType<typeof scheduler>
