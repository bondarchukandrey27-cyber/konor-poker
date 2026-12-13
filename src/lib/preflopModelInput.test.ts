import { describe, expect, it } from 'vitest'
import { validatePreflopModelInput, type PreflopModelInput } from './preflopModelInput'

const valid: PreflopModelInput = { situationId: 'pf-control', potBb: 3, callCostBb: 1, effectiveStackBb: 40, opponentRange: [{ cards: ['Qs', 'Qh'], weight: 1 }], foldProbabilityByAction: { call: .2 }, terminalPayoffs: { call: { fold: 1, win: 4, tie: 2, loss: -1 } }, continuationPolicy: 'weighted-range-terminal-rollout-v1' }
describe('preflop Model EV input gate', () => {
  it('accepts complete explicit model inputs', () => expect(validatePreflopModelInput(valid)).toEqual([]))
  it('rejects chart metadata without a pot, cost, range and continuation policy', () => {
    const errors = validatePreflopModelInput({ ...valid, potBb: 0, callCostBb: 50, opponentRange: [], continuationPolicy: '' })
    expect(errors).toEqual(expect.arrayContaining(['potBb must be positive', 'callCostBb exceeds effective stack', 'opponent range is required', 'continuation policy is required']))
  })
})
