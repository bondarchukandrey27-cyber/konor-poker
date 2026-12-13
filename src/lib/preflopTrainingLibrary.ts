import type { PreflopTrainingSituation } from './preflopTraining'

export interface PreflopTrainingPack {
  version: number
  source: string
  count: number
  evPolicy: string
  situations: PreflopTrainingSituation[]
}

/** A pack row is eligible for user-facing EV training only when its declared
 * model is backed by a numeric exact or documented approximate evaluation.
 * Chart frequencies alone are intentionally not sufficient evidence. */
export function evReadyPreflopSituations(pack: PreflopTrainingPack): PreflopTrainingSituation[] {
  return pack.situations.filter((situation) => situation.ev?.status === 'exact' || situation.ev?.status === 'approximate')
}

let pending: Promise<PreflopTrainingPack> | undefined

export function loadPreflopTrainingPack(): Promise<PreflopTrainingPack> {
  if (!pending) {
    pending = fetch('/mtt-preflop-v1/index.json').then(async (response) => {
      if (!response.ok) throw new Error('Preflop training pack unavailable')
      const pack = await response.json() as PreflopTrainingPack
      if (pack.version !== 1 || !Array.isArray(pack.situations) || pack.situations.length < 5000) throw new Error('Invalid preflop training pack')
      if (new Set(pack.situations.map((s) => s.id)).size !== pack.situations.length) throw new Error('Preflop training pack contains duplicate IDs')
      const scenarios = new Set(pack.situations.map((s) => s.scenario).filter(Boolean))
      const stacks = new Set(pack.situations.map((s) => s.stack).filter(Boolean))
      // Older synthetic fixtures may omit metadata, but a production pack must
      // prove that it is not a single repeated spot in disguise.
      if (scenarios.size && scenarios.size < 3) throw new Error('Preflop training pack lacks scenario diversity')
      if (stacks.size && stacks.size < 3) throw new Error('Preflop training pack lacks stack diversity')
      return pack
    }).catch((error) => { pending = undefined; throw error })
  }
  return pending
}

export function resetPreflopTrainingPackCache(): void { pending = undefined }
