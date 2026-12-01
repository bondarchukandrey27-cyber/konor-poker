import { describe, expect, it } from 'vitest'
import { assessActionEv, assessStrategyFrequency } from './strategyAssessment'

describe('Solver strategy ratings', () => {
  it.each([
    [100, 'shark'], [99.99, 'barracuda'], [99.5, 'barracuda'], [90, 'barracuda'], [75, 'barracuda'],
    [50, 'dolphin'], [25, 'dolphin'], [20, 'octopus'], [0.5, 'octopus'], [0.01, 'octopus'], [0, 'fish'],
  ] as const)('rates %s%% as %s', (frequency, tier) => {
    expect(assessStrategyFrequency(frequency).tier).toBe(tier)
  })

  it('treats low-frequency mixed actions as supported and non-mistakes', () => {
    expect(assessStrategyFrequency(20)).toMatchObject({ tier: 'octopus', grade: 'partial' })
  })

  it('does not rate missing or approximate strategy data', () => {
    expect(assessStrategyFrequency(null)).toMatchObject({ tier: null, grade: null })
    expect(assessStrategyFrequency(100, false)).toMatchObject({ tier: null, grade: null })
    expect(assessStrategyFrequency(Number.NaN)).toMatchObject({ tier: null, grade: null })
  })
})


describe('EV decision rating', () => {
  it('accepts a low frequency action with the same EV as the best action', () => {
    expect(assessActionEv([2, 2], [0.99, 0.01], 1, 10)).toMatchObject({ grade: 'correct', loss: 0, bestEv: 2 })
  })

  it('uses the loss in BB and pot size when comparing actions', () => {
    expect(assessActionEv([2, -1], [0.9, 0.1], 1, 10)).toMatchObject({ grade: 'partial', loss: 3, bestEv: 2 })
    expect(assessActionEv([2, -1.1], [0.9, 0.1], 1, 10)).toMatchObject({ grade: 'wrong', loss: 3.1 })
  })

  it('does not assign EV to invalid, incomplete or approximate node data', () => {
    expect(assessActionEv([1], [0.5, 0.5], 0, 5)).toBeNull()
    expect(assessActionEv([1, Number.NaN], [0.5, 0.5], 0, 5)).toBeNull()
    expect(assessActionEv([1, 0], [0.5, 0.5], 0, 5, false)).toBeNull()
    expect(assessActionEv([1, 0], [0.5, 0.5], 0, 0)).toBeNull()
  })
})
