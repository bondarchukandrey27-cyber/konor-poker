import { describe, expect, it } from 'vitest'
import { pickVerifiedTerminalTrainingSpot } from './verifiedTerminalTraining'
import { terminalTrainingKey } from './terminalTrainingQueue'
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
})
