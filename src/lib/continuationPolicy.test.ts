import { describe, expect, it } from 'vitest'
import { createBettingState } from './postflopBetting'
import { continuationPolicy } from './continuationEv'
import { emptyStats, type OpponentProfile } from './intelligentOpponents'

const extreme: OpponentProfile = {
  id: 'extreme', nickname: 'Extreme', archetype: 'Maniac', variant: 0,
  base: { vpip: 0, pfr: 1, threeBet: 1, call: 0 }, stats: emptyStats(),
}

describe('continuation policy probability contract', () => {
  it('normalizes overlapping model priors to non-negative unit mass', () => {
    const state = createBettingState([
      { id: 'BTN', stack: 10, committed: 0, streetCommitted: 0 },
      { id: 'BB', stack: 10, committed: 1, streetCommitted: 1 },
    ], 'preflop')
    const options = continuationPolicy(state, 'BTN', ['2c', '7d'], [], extreme)
    expect(options.length).toBeGreaterThan(0)
    expect(options.every(option => Number.isFinite(option.probability) && option.probability >= 0)).toBe(true)
    expect(options.reduce((sum, option) => sum + option.probability, 0)).toBeCloseTo(1, 12)
  })
})
