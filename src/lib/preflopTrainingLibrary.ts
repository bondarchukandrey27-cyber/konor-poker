import type { PreflopTrainingSituation } from './preflopTraining'

export interface PreflopTrainingPack {
  version: number
  source: string
  count: number
  evPolicy: string
  situations: PreflopTrainingSituation[]
}

let pending: Promise<PreflopTrainingPack> | undefined

export function loadPreflopTrainingPack(): Promise<PreflopTrainingPack> {
  if (!pending) {
    pending = fetch('/mtt-preflop-v1/index.json').then(async (response) => {
      if (!response.ok) throw new Error('Preflop training pack unavailable')
      const pack = await response.json() as PreflopTrainingPack
      if (pack.version !== 1 || !Array.isArray(pack.situations) || pack.situations.length < 5000) throw new Error('Invalid preflop training pack')
      if (new Set(pack.situations.map((s) => s.id)).size !== pack.situations.length) throw new Error('Preflop training pack contains duplicate IDs')
      return pack
    }).catch((error) => { pending = undefined; throw error })
  }
  return pending
}

export function resetPreflopTrainingPackCache(): void { pending = undefined }
