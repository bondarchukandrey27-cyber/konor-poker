import { describe, expect, it } from 'vitest'
import { careerStageForXp, progressFromXp, rankForXp, readStoredXp, tournamentRecommendation, writeStoredXp, xpForDecision } from './playerProgress'

describe('player progression', () => {
  it('ranks by verified decision quality, not volume', () => {
    expect(xpForDecision('wrong', 2)).toBe(0)
    expect(xpForDecision('correct', undefined, 0.4)).toBeGreaterThan(xpForDecision('correct', undefined, 1))
    expect(rankForXp(2500)).toBe('SHARK')
    expect(progressFromXp(701).rank).toBe('DOLPHIN')
    expect(careerStageForXp(0)).toBe('novice')
    expect(careerStageForXp(2200)).toBe('professional')
    expect(careerStageForXp(7000)).toBe('world-champion')
  })
  it('recommends the weakest sufficiently observed street', () => {
    expect(tournamentRecommendation({ byStreet: { flop: { decisions: 4, correctDecisions: 3 }, turn: { decisions: 4, correctDecisions: 1 } } })).toBe('train:turn')
    expect(tournamentRecommendation({ byStreet: { river: { decisions: 1, correctDecisions: 0 } } })).toBeNull()
  })
  it('round-trips XP and rejects malformed storage values', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) }
    writeStoredXp(storage, 42.7)
    expect(readStoredXp(storage)).toBe(43)
    values.set('sharky-player-xp-v1', 'not-a-number')
    expect(readStoredXp(storage)).toBe(0)
    writeStoredXp(storage, -20)
    expect(readStoredXp(storage)).toBe(0)
  })
})
