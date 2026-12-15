import { preflopModelEv, type PreflopModelResult } from './preflopModelEv'
import type { OpponentProfile } from './intelligentOpponents'
import type { MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'

export interface PreflopModelWorkerRequest {
  state: MttHandState
  setup: MttHandSetup
  ranges: MttRangeSets
  profiles: Record<string, OpponentProfile>
  samples: number
  seed: number
}

export type PreflopModelWorkerResponse = { ok: true; result: PreflopModelResult } | { ok: false; error: string }

const scope = globalThis as typeof globalThis & { onmessage?: (event: MessageEvent<PreflopModelWorkerRequest>) => void; postMessage?: (value: PreflopModelWorkerResponse) => void }
scope.onmessage = (event) => {
  try {
    const payload = event.data
    scope.postMessage?.({ ok: true, result: preflopModelEv(payload.state, payload.setup, payload.ranges, payload.profiles, payload.samples, payload.seed) })
  } catch (error) {
    scope.postMessage?.({ ok: false, error: error instanceof Error ? error.message : 'Preflop Model EV failed' })
  }
}
