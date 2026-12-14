import { describe, expect, it } from 'vitest'
import { exactMultiwayRangeAllInEv } from './multiwayRangeAllInEv'

describe('exact weighted multiway terminal EV', () => {
  it('enumerates weighted non-overlapping combos and side pots', () => {
    const result = exactMultiwayRangeAllInEv({
      heroId: 'hero', heroCards: ['As', 'Ah'], heroCommittedBefore: 2,
      board: ['2c', '7d', '9h', 'Ks'], maxStates: 100,
      opponents: [
        { id: 'short', committed: 3, range: [{ cards: ['Qc', 'Qd'], weight: 1 }] },
        { id: 'deep', committed: 5, range: [{ cards: ['Jc', 'Jd'], weight: 1 }] },
      ],
    })
    expect(result.weightedStates).toBe(1)
    expect(result.runouts).toBe(42)
    expect(result.investedBb).toBe(3)
    expect(result.source).toBe('exact-terminal-weighted-range')
    expect(Number.isFinite(result.evBb)).toBe(true)
  })

  it('rejects an exact calculation that exceeds its state budget', () => {
    expect(() => exactMultiwayRangeAllInEv({
      heroId: 'hero', heroCards: ['As', 'Ah'], heroCommittedBefore: 0,
      opponents: [{ id: 'villain', committed: 5, range: [
        { cards: ['Kc', 'Kd'], weight: 1 }, { cards: ['Qc', 'Qd'], weight: 1 },
      ] }], maxStates: 1,
    })).toThrow('exceeds exact budget')
  })

  it('rejects ambiguous seat ids and duplicate weighted combos', () => {
    const base = { heroId: 'hero', heroCards: ['As', 'Ah'] as const, heroCommittedBefore: 0,
      board: ['2c', '7d', '9h', 'Ks'] as const, maxStates: 100 }
    expect(() => exactMultiwayRangeAllInEv({ ...base, opponents: [
      { id: 'villain', committed: 5, range: [{ cards: ['Kc', 'Kd'], weight: 1 }, { cards: ['Kd', 'Kc'], weight: 1 }] },
    ] })).toThrow('Duplicate combo')
    expect(() => exactMultiwayRangeAllInEv({ ...base, opponents: [
      { id: 'villain', committed: 5, range: [{ cards: ['Kc', 'Kd'], weight: 1 }] },
      { id: 'villain', committed: 5, range: [{ cards: ['Qc', 'Qd'], weight: 1 }] },
    ] })).toThrow('seat')
  })
})
