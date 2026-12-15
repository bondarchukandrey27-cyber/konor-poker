import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pickVerifiedTerminalTrainingSpot } from './verifiedTerminalTraining'
import { terminalTrainingAlternatives, terminalTrainingKey } from './terminalTrainingQueue'
import { validateTerminalBbV2Batch } from './terminalBbV2'
import type { VerifiedTerminalTrainingSpot } from './verifiedTerminalTraining'

const spots = [
  { row: { template: 'a', hero: 'AKs', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3, returned: 0, finalPot: 10, equity: .6, callEv: 3, foldEv: 0, rounding: .001 }, alternatives: [] },
  { row: { template: 'b', hero: 'QJs', villain: 'BTN', players: 2, stack: 5, pot: 7, call: 3, returned: 0, finalPot: 10, equity: .4, callEv: 1, foldEv: 0, rounding: .001 }, alternatives: [] },
] as unknown as VerifiedTerminalTrainingSpot[]

describe('verified terminal training integration', () => {
  it('returns a spot with its exact alternatives and does not repeat keys', () => {
    const selected = pickVerifiedTerminalTrainingSpot(spots, new Set([terminalTrainingKey(spots[0].row)]))
    expect(selected?.row.template).toBe('b')
  })

  it('can exhaust the published catalog without repeating a strategic key', () => {
    const batch = validateTerminalBbV2Batch(JSON.parse(readFileSync(resolve(process.cwd(), 'public/terminal-bb-v2.json'), 'utf8')))
    const catalog = batch.rows.map(row => ({ row, alternatives: terminalTrainingAlternatives(row) })) as VerifiedTerminalTrainingSpot[]
    const seen = new Set<string>()
    for (let i = 0; i < catalog.length; i++) {
      const selected = pickVerifiedTerminalTrainingSpot(catalog, seen)
      expect(selected).not.toBeNull()
      seen.add(terminalTrainingKey(selected!.row))
    }
    expect(pickVerifiedTerminalTrainingSpot(catalog, seen)).toBeNull()
    expect(seen.size).toBe(2704)
  })
})
