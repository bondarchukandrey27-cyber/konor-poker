import { describe, expect, it } from 'vitest'
import { challengesFor } from './trainingChallenges'

describe('training challenges', () => {
  it('is deterministic and uses verified decision counts', () => {
    const stats = { decisions: 5, correctDecisions: 3, byStreet: { turn: { decisions: 2, correctDecisions: 0 }, flop: { decisions: 3, correctDecisions: 3 } } }
    const a = challengesFor(new Date('2026-12-07T00:00:00Z'), stats, 'novice')
    const b = challengesFor(new Date('2026-12-07T00:00:00Z'), stats, 'novice')
    expect(a).toEqual(b)
    expect(a[0].completed).toBe(true)
    expect(a[1].progress).toBe(3)
    expect(a[2].title).toBe('Focus: turn')
  })
})
