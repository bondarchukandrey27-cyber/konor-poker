import { describe, expect, it } from 'vitest'
import { classifyPreflopSituation, matchesTrainingEvent, prioritizeForTrainingEvent, prioritizePreflopSituations } from './preflopDifficulty'

describe('preflop difficulty classification', () => {
  it('marks close mixed frequencies as borderline without changing them', () => {
    const spot = { scenario: 'open', hero: 'BTN', stack: 20, actionWeights: { raise: .46, call: .02, fold: .52 } as const }
    const result = classifyPreflopSituation(spot)
    expect(result.difficulty).toBe('borderline')
    expect(result.tags).toContain('medium-stack')
  })

  it('distinguishes fundamental and complex spots from their supplied frequencies', () => {
    const fundamental = classifyPreflopSituation({ scenario: 'open', hero: 'UTG', stack: 100, actionWeights: { raise: 1, call: 0, fold: 0 } })
    const complex = classifyPreflopSituation({ scenario: 'vs-3bet', hero: 'BTN', villain: 'BB', stack: 15, actionWeights: { raise: .38, call: .31, fold: .31 } })
    expect(fundamental.difficulty).toBe('fundamental')
    expect(['borderline', 'complex']).toContain(complex.difficulty)
  })

  it('prioritizes difficult situations while preserving stable ties', () => {
    const easy = { id: 'easy', scenario: 'open', hero: 'UTG', stack: 100, actionWeights: { raise: 1, call: 0, fold: 0 } }
    const hard = { id: 'hard', scenario: 'bb-defense', hero: 'BB', villain: 'BTN', stack: 20, actionWeights: { raise: .33, call: .34, fold: .33 } }
    expect(prioritizePreflopSituations([easy, hard]).map((item) => item.id)).toEqual(['hard', 'easy'])
  })

  it('prioritizes event-matching situations without dropping the rest of the pack', () => {
    const spots = [
      { id: 'deep-open', scenario: 'open', hero: 'BTN', stack: 100, actionWeights: { raise: 1, call: 0, fold: 0 } },
      { id: 'short-vs', scenario: 'vs-3bet', hero: 'BTN', stack: 10, actionWeights: { raise: .4, call: .3, fold: .3 } },
      { id: 'bb', scenario: 'bb-defense', hero: 'BB', stack: 20, actionWeights: { raise: .3, call: .4, fold: .3 } },
    ]
    expect(prioritizeForTrainingEvent(spots, 'short-stack').map((item) => item.id)).toEqual(['short-vs', 'bb', 'deep-open'])
    expect(prioritizeForTrainingEvent(spots, 'unknown').map((item) => item.id)).toHaveLength(3)
    expect(matchesTrainingEvent(spots[2], 'bb-defense')).toBe(true)
    expect(matchesTrainingEvent(spots[0], 'short-stack')).toBe(false)
  })
})
