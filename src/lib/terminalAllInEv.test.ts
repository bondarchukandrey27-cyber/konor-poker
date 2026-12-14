import { describe, expect, it } from 'vitest'
import { exactTerminalAllInEv } from './terminalAllInEv'

describe('exact terminal all-in EV', () => {
  it('enumerates a HU river and uses decision-relative investment', () => {
    const result = exactTerminalAllInEv({ heroId: 'hero', heroCommittedBefore: 0, board: ['2c', '7d', '9h', 'Ks'], seats: [
      { id: 'hero', holeCards: ['As', 'Ah'], committed: 5 },
      { id: 'villain', holeCards: ['Qc', 'Qd'], committed: 5 },
    ] })
    expect(result.boards).toBe(44)
    expect(result.averagePayoutBb).toBeGreaterThan(0)
    expect(result.evBb).toBeCloseTo(result.averagePayoutBb - 5, 12)
  })

  it('settles a three-way side pot only among eligible players', () => {
    const result = exactTerminalAllInEv({ heroId: 'hero', heroCommittedBefore: 2, board: ['2c', '7d', '9h', 'Ks'], seats: [
      { id: 'hero', holeCards: ['As', 'Ah'], committed: 5 },
      { id: 'short', holeCards: ['Qc', 'Qd'], committed: 3 },
      { id: 'deep', holeCards: ['Jc', 'Jd'], committed: 5 },
    ] })
    expect(result.boards).toBe(42)
    expect(result.investedBb).toBe(3)
    expect(Number.isFinite(result.evBb)).toBe(true)
  })
})
