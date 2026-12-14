import { preflopModelEv, type PreflopModelResult } from './preflopModelEv'
import type { OpponentProfile } from './intelligentOpponents'
import type { MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'
import type { PreflopModelWorkerRequest, PreflopModelWorkerResponse } from './preflopModelWorker'

export function runPreflopModelEv(
  state: MttHandState,
  setup: MttHandSetup,
  ranges: MttRangeSets,
  profiles: Record<string, OpponentProfile>,
  samples = 256,
  seed = Date.now(),
): Promise<PreflopModelResult> {
  if (typeof Worker === 'undefined') return Promise.resolve(preflopModelEv(state, setup, ranges, profiles, samples, seed))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./preflopModelWorker.ts', import.meta.url), { type: 'module' })
    const cleanup = () => { worker.terminate() }
    worker.onmessage = (event: MessageEvent<PreflopModelWorkerResponse>) => {
      cleanup()
      if (event.data.ok) resolve(event.data.result)
      else reject(new Error(event.data.error))
    }
    worker.onerror = (event) => { cleanup(); reject(new Error(event.message || 'Preflop Model Worker failed')) }
    const request: PreflopModelWorkerRequest = { state, setup, ranges, profiles, samples, seed }
    worker.postMessage(request)
  })
}
