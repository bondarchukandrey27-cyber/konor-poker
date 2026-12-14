import { describe, expect, it } from 'vitest'
import { terminalAllInToMathResult, terminalRowToMathResult } from './terminalMathAdapter'
import { validateTerminalBbV2Batch } from './terminalBbV2'
import { readFileSync } from 'node:fs'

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

  it('imports a validated catalog row into the archive contract', () => {
    const row = validateTerminalBbV2Batch(JSON.parse(readFileSync('public/terminal-bb-v2.json', 'utf8'))).rows[0]
    const result = terminalRowToMathResult(row)
    expect(result.kind).toBe('exact')
    expect(result.actions.map(action => action.ev)).toEqual([row.callEv, row.foldEv])
    expect(result.errorBoundBb).toBe(row.rounding)
    expect(result.actions.every(action => action.frequency === null)).toBe(true)
  })
})
