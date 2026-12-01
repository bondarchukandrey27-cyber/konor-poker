import { describe, expect, it } from 'vitest'
import { achievementsFor, summarizeTournament } from './tournamentAnalytics'

describe('tournament analytics', () => {
  it('aggregates verified EV and street/position decisions', () => {
    const summary = summarizeTournament({ hands: { a: { correct: 2, partial: 1, wrong: 1, result: 'complete', evLossBb: 0.35, byStreet: { turn: { decisions: 2, correct: 1, wrong: 1 } }, byPosition: { BB: { decisions: 2, correct: 1, wrong: 1 } }, errors: ['Call'] } } })
    expect(summary.evLossBb).toBe(0.35); expect(summary.weakness).toBe('turn'); expect(summary.commonErrors).toEqual(['Call'])
  })
  it('only awards evidence-backed improvements', () => {
    const current = summarizeTournament({ hands: { a: { correct: 12, partial: 0, wrong: 0, result: 'complete', evLossBb: 0.2 } } })
    const previous = summarizeTournament({ hands: { b: { correct: 10, partial: 0, wrong: 0, result: 'complete', evLossBb: 0.5 } } })
    expect(achievementsFor(current, previous).find((item) => item.id === 'ev-down')?.earned).toBe(true)
    expect(achievementsFor(current).find((item) => item.id === 'ev-down')?.earned).toBe(false)
  })
})
