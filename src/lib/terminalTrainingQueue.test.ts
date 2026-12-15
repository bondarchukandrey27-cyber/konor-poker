import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { terminalTrainingAlternatives, terminalTrainingDecision, terminalTrainingKey, pickUnseenTerminalTraining, validateTerminalTrainingRows } from './terminalTrainingQueue'
import { validateTerminalBbV2Batch, type TerminalBbV2Row } from './terminalBbV2'

const rows: TerminalBbV2Row[] = [
  { template: 'a', hero: 'AKs', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3, returned: 0, finalPot: 10, equity: .6, callEv: 3, foldEv: 0, rounding: .001 },
  { template: 'b', hero: 'QJs', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3, returned: 0, finalPot: 10, equity: .4, callEv: 1, foldEv: 0, rounding: .001 },
]

describe('exact terminal training queue', () => {
  it('selects an unseen row and preserves exact alternatives', () => {
    const key = terminalTrainingKey(rows[0])
    expect(pickUnseenTerminalTraining(rows, new Set([key]))).toEqual(rows[1])
    expect(terminalTrainingAlternatives(rows[0])).toEqual([
      { action: 'call', evBb: 3, source: 'terminal-all-in-equity', errorBoundBb: .001 },
      { action: 'fold', evBb: 0, source: 'terminal-all-in-equity', errorBoundBb: 0 },
    ])
  })

  it('returns null instead of silently repeating after exhaustion', () => {
    const seen = new Set(rows.map(terminalTrainingKey))
    expect(pickUnseenTerminalTraining(rows, seen)).toBeNull()
  })

  it('validates every exposed row before queueing it', () => {
    expect(() => validateTerminalTrainingRows(rows)).not.toThrow()
    expect(() => validateTerminalTrainingRows([rows[0], rows[0]])).toThrow('Duplicate terminal training key')
    expect(() => validateTerminalTrainingRows([{ ...rows[0], callEv: Number.NaN }])).toThrow('complete EV coverage')
  })

  it('returns a provenance-first comparison for the selected action', () => {
    const decision = terminalTrainingDecision(rows[0], 'fold')
    expect(decision.selectedEvBb).toBe(0)
    expect(decision.bestEvBb).toBe(3)
    expect(decision.gapBb).toBe(3)
    expect(decision.uncertain).toBe(false)
    expect(decision.source).toBe('terminal-all-in-equity')
  })

  it('validates the published exact catalog, not just test fixtures', () => {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), 'public/terminal-bb-v2.json'), 'utf8'))
    const batch = validateTerminalBbV2Batch(raw)
    validateTerminalTrainingRows(batch.rows)
    expect(batch.rows).toHaveLength(2704)
    expect(batch.rows.filter(row => row.callEv > 0)).toHaveLength(1613)
  })
})
