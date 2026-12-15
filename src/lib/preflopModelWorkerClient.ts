import { preflopModelEv, type PreflopModelResult } from './preflopModelEv'
import type { OpponentProfile } from './intelligentOpponents'
import type { MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'
import type { PreflopModelWorkerRequest, PreflopModelWorkerResponse } from './preflopModelWorker'

export interface PricedPreflopNode {
  hand: MttHandState
  setup: MttHandSetup
  ranges: MttRangeSets
  result: PreflopModelResult
}

export function currentPreflopPrice(
  node: PricedPreflopNode | null, hand: MttHandState | null, setup: MttHandSetup, ranges: MttRangeSets,
): PreflopModelResult | null {
  return node && node.hand === hand && node.setup === setup && node.ranges === ranges ? node.result : null
}

export function runPreflopModelEv(
  state: MttHandState,
  setup: MttHandSetup,
  ranges: MttRangeSets,
  profiles: Record<string, OpponentProfile>,
  samples = 256,
  seed = Date.now(),
  signal?: AbortSignal,
): Promise<PreflopModelResult> {
  if (signal?.aborted) return Promise.reject(signal.reason)
  if (typeof Worker === 'undefined') return Promise.resolve().then(() => {
    signal?.throwIfAborted()
    return preflopModelEv(state, setup, ranges, profiles, samples, seed)
  })
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./preflopModelWorker.ts', import.meta.url), { type: 'module' })
    const cleanup = () => {
      signal?.removeEventListener('abort', abort)
      worker.terminate()
    }
    const abort = () => { cleanup(); reject(signal?.reason) }
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = (event: MessageEvent<PreflopModelWorkerResponse>) => {
      cleanup()
      if (event.data.ok) resolve(event.data.result)
      else reject(new Error(event.data.error))
    }
    worker.onerror = (event) => { cleanup(); reject(new Error(event.message || 'Preflop Model Worker failed')) }
    worker.onmessageerror = () => { cleanup(); reject(new Error('Invalid Preflop Model Worker response')) }
    const request: PreflopModelWorkerRequest = { state, setup, ranges, profiles, samples, seed }
    try { worker.postMessage(request) }
    catch (error) { cleanup(); reject(error) }
  })
}
