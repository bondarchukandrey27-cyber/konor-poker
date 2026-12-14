import { describe, expect, it } from 'vitest'
import { terminalAllInToMathResult } from './terminalMathAdapter'

describe('terminal Math Engine adapter', () => {
  it('stores exact EV and provenance without inventing frequencies', () => {
    const result = terminalAllInToMathResult({
      heroId: 'hero', heroCommittedBefore: 0, board: ['2c', '7d', '9h', 'Ks'], seats: [
        { id: 'hero', holeCards: ['As', 'Ah'], committed: 5 },
        { id: 'villain', holeCards: ['Qc', 'Qd'], committed: 5 },
      ],
    })
    expect(result.kind).toBe('exact')
    expect(result.unit).toBe('bb')
    expect(result.actions.map(action => action.frequency)).toEqual([null, null])
    expect(result.decisionNodes?.[0].actionEvs.call).toBe(result.actions[0].ev)
    expect(result.treeKey).toMatch(/^v3-[0-9a-f]{64}$/)
  })
})
