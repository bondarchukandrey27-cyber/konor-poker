import { describe, expect, it } from 'vitest'
import { dealPreflopTrainingSituation, filterUnseenTrainingSituations, nextTrainingPackIndex, trainingCandidateCount } from './preflopTrainingDeal'
import type { MttRangeSets } from './mttHandSim'
import type { PreflopTrainingSituation } from './preflopTraining'

describe('preflop training deal', () => {
  it('excludes already dealt situations from ordinary training', () => {
    const a = { id: 'a' } as PreflopTrainingSituation
    const b = { id: 'b' } as PreflopTrainingSituation
    expect(filterUnseenTrainingSituations([a, b], new Set(['a']))).toEqual([b])
  })
  it('tries up to five assigned situations while keeping ordinary play bounded', () => {
    expect(trainingCandidateCount(0, 100)).toBe(24)
    expect(trainingCandidateCount(3, 100)).toBe(3)
    expect(trainingCandidateCount(9, 100)).toBe(5)
    expect(trainingCandidateCount(9, 2)).toBe(2)
  })
  it('stratifies ordinary pack sampling while preserving strict corrective order', () => {
    const ordinary = Array.from({ length: 100 }, (_, cursor) => nextTrainingPackIndex(cursor, 10000))
    expect(new Set(ordinary).size).toBe(100)
    expect(ordinary[0]).toBe(0)
    expect(ordinary[1]).toBe(997)
    expect(nextTrainingPackIndex(4, 5, true)).toBe(4)
    expect(nextTrainingPackIndex(5, 5, true)).toBe(0)
  })

  it('can walk the full active pack without repeating a strategic slot', () => {
    const sequence = Array.from({ length: 10000 }, (_, cursor) => nextTrainingPackIndex(cursor, 10000))
    expect(new Set(sequence).size).toBe(10000)
    expect(sequence.at(-1)).toBe(997 * 9999 % 10000)
    expect(nextTrainingPackIndex(10000, 10000)).toBe(0)
  })

  it('never returns duplicate cards and refuses an impossible chart target', () => {
    const situation = { id: 'impossible', chartId: 'missing', hand: 'AA', stack: 20, players: 6, hero: 'BTN', scenario: 'open', actionWeights: { raise: 1, call: 0, fold: 0 }, preferredAction: 'raise', errorCategories: [], ev: { status: 'unavailable' }, rangeModel: { type: 'gto', adaptationReady: true, opponentProfiles: [] } } as unknown as PreflopTrainingSituation
    const result = dealPreflopTrainingSituation(situation, {} as MttRangeSets, () => 0.5, 2)
    expect(result).toBeNull()
  })

  it('refuses chart-only rows before attempting to deal them', () => {
    const chartOnly = { id: 'chart-only', ev: { status: 'unavailable' } } as PreflopTrainingSituation
    expect(dealPreflopTrainingSituation(chartOnly, {} as MttRangeSets)).toBeNull()
  })
})
