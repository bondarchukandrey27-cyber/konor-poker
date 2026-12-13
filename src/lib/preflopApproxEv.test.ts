import { describe, expect, it } from 'vitest'
import { approximatePreflopEv } from './preflopApproxEv'

describe('documented approximate preflop EV', () => {
  it('requires explicit bounded assumptions and keeps fold at zero', () => {
    const result = approximatePreflopEv({ potBb: 3, callCostBb: 1, raiseRiskBb: 5, raiseAmountBb: 5, equityVsContinuingRange: 0.5, foldEquity: 0.4, realization: 0.9 })!
    expect(result.source).toBe('approximate-range-model-v1')
    expect(result.model).toBe('single-node-chip-ev')
    expect(result.simulationCount).toBe(0)
    expect(result.errorBoundBb).toBeNull()
    expect(result.assumptionNotes).toHaveLength(3)
    expect(result.actionEvs.fold).toBe(0)
    expect(result.confidence).toBe('model-dependent')
  })
  it('returns unavailable for missing or invalid assumptions', () => {
    expect(approximatePreflopEv({ potBb: 3, callCostBb: 1, raiseRiskBb: 5, raiseAmountBb: 5, equityVsContinuingRange: Number.NaN, foldEquity: 0.4, realization: 0.9 })).toBeNull()
  })
})
