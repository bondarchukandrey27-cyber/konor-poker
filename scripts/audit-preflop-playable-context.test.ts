import { describe, expect, it } from 'vitest'
import { auditPlayableContexts } from './audit-preflop-playable-context.mjs'

const chart = { id: 'open-UTG-8max', formats: ['mtt'], hero: ['UTG'], players: [8], stacks: [5], scenario: 'open', rangeTypes: ['gto'] }
const spot = { id: 'pf-a', chartId: chart.id, hero: 'UTG', players: 8, stack: 5, scenario: 'open', rangeModel: { type: 'gto' } }

describe('preflop playable context audit', () => {
  it('rejects a chart copied across table sizes even when the ID is unique', () => {
    const result = auditPlayableContexts([spot, { ...spot, id: 'pf-b', players: 6 }, { ...spot, id: 'pf-c', players: 9 }], { 5: [chart] })
    expect(result.contextEligible).toBe(1)
    expect(result.contextRejected).toBe(2)
    expect(result.eligibleIds).toEqual(['pf-a'])
    expect(result.reasons['chart-table-mismatch']).toBe(2)
    expect(result.reasons['invalid-table-position']).toBe(1)
  })
  it('rejects missing chart and context mismatches', () => {
    const result = auditPlayableContexts([{ ...spot, chartId: 'missing' }, { ...spot, id: 'pf-b', scenario: 'vs-raise' }], { 5: [chart] })
    expect(result.contextEligible).toBe(0)
    expect(result.reasons['missing-chart']).toBe(1)
    expect(result.reasons['chart-context-mismatch']).toBe(1)
  })
})
