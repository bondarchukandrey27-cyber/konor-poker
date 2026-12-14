import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { validateTerminalBbV2Batch } from './terminalBbV2'

describe('verified terminal preflop EV catalog', () => {
  it('validates the generated exact-equity batch and payoff equation', () => {
    const batch = validateTerminalBbV2Batch(JSON.parse(readFileSync('public/terminal-bb-v2.json', 'utf8')))
    expect(batch.rows).toHaveLength(2704)
    expect(batch.rows.filter(row => row.callEv > 0)).toHaveLength(1613)
    expect(new Set(batch.rows.map(row => row.template)).size).toBeGreaterThan(10)
  })

  it('rejects a row whose bank equation is inconsistent', () => {
    expect(() => validateTerminalBbV2Batch({ version: 2, rows: [{
      template: 'x', hero: 'AA', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3,
      returned: 0, finalPot: 10, equity: .5, callEv: 99, foldEv: 0, rounding: 0,
    }] })).toThrow('equation')
  })

  it('rejects a row that omits the call contribution from the final pot', () => {
    expect(() => validateTerminalBbV2Batch({ version: 2, rows: [{
      template: 'x', hero: 'AA', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3,
      returned: 0, finalPot: 7, equity: .5, callEv: .5, foldEv: 0, rounding: 0,
    }] })).toThrow('pot equation')
  })
})
