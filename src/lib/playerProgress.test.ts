import { describe, expect, it } from 'vitest'
import { progressFromXp, rankForXp, tournamentRecommendation, xpForDecision } from './playerProgress'

describe('player progression', () => {
  it('ranks by verified decision quality, not volume', () => {
    expect(xpForDecision('wrong', 2)).toBe(0)
    expect(xpForDecision('correct', undefined, 0.4)).toBeGreaterThan(xpForDecision('correct', undefined, 1))
    expect(rankForXp(2500)).toBe('SHARK')
    expect(progressFromXp(701).rank).toBe('DOLPHIN')
  })
  it('recommends the weakest sufficiently observed street', () => {
    expect(tournamentRecommendation({ byStreet: { flop: { decisions: 4, correctDecisions: 3 }, turn: { decisions: 4, correctDecisions: 1 } } })).toBe('train:turn')
    expect(tournamentRecommendation({ byStreet: { river: { decisions: 1, correctDecisions: 0 } } })).toBeNull()
  })
})
