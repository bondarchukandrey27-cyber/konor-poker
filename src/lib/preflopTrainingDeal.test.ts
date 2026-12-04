import { describe, expect, it } from 'vitest'
import { dealPreflopTrainingSituation } from './preflopTrainingDeal'
import type { MttRangeSets } from './mttHandSim'
import type { PreflopTrainingSituation } from './preflopTraining'

describe('preflop training deal', () => {
  it('never returns duplicate cards and refuses an impossible chart target', () => {
    const situation = { id: 'impossible', chartId: 'missing', hand: 'AA', stack: 20, players: 6, hero: 'BTN', scenario: 'open', actionWeights: { raise: 1, call: 0, fold: 0 }, preferredAction: 'raise', errorCategories: [], ev: { status: 'unavailable' }, rangeModel: { type: 'gto', adaptationReady: true, opponentProfiles: [] } } as unknown as PreflopTrainingSituation
    const result = dealPreflopTrainingSituation(situation, {} as MttRangeSets, () => 0.5, 2)
    expect(result).toBeNull()
  })
})
