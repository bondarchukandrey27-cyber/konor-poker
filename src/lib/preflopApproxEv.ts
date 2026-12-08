import type { Action } from './range'

export interface ApproxEvInputs {
  potBb: number
  callCostBb: number
  raiseRiskBb: number
  raiseAmountBb: number
  equityVsContinuingRange: number
  foldEquity: number
  realization: number
}

export interface ApproxEvResult {
  source: 'approximate-range-model-v1'
  model: 'single-node-chip-ev'
  unit: 'bb'
  confidence: 'model-dependent'
  simulationCount: 0
  errorBoundBb: null
  assumptionNotes: readonly string[]
  actions: Action[]
  actionEvs: Record<Action, number>
  assumptions: ApproxEvInputs
}

/**
 * Explicit model-dependent ChipEV estimate. This is never used without all
 * inputs supplied by a caller. It is not a GTO solution and does not model
 * ICM, future branching or multiway play.
 */
export function approximatePreflopEv(input: ApproxEvInputs): ApproxEvResult | null {
  const values = Object.values(input)
  if (!values.every(Number.isFinite) || input.potBb < 0 || input.callCostBb < 0 || input.raiseRiskBb < 0 || input.raiseAmountBb < 0 || input.equityVsContinuingRange < 0 || input.equityVsContinuingRange > 1 || input.foldEquity < 0 || input.foldEquity > 1 || input.realization < 0 || input.realization > 1) return null
  const call = input.equityVsContinuingRange * (input.potBb + input.callCostBb) * input.realization - input.callCostBb
  const raise = input.foldEquity * input.potBb + (1 - input.foldEquity) * (input.equityVsContinuingRange * (input.potBb + input.raiseAmountBb) * input.realization - input.raiseRiskBb)
  return {
    source: 'approximate-range-model-v1', model: 'single-node-chip-ev', unit: 'bb', confidence: 'model-dependent',
    // This evaluator is a closed-form range model, not a rollout. Explicitly
    // report zero simulations and no statistical error bound so callers cannot
    // present it as Monte Carlo or solver EV.
    simulationCount: 0, errorBoundBb: null,
    assumptionNotes: [
      'Fold EV is fixed at zero from the decision point.',
      'Call uses equity versus the supplied continuing range and the supplied realization factor.',
      'Raise uses the supplied fold-equity estimate and does not model later betting branches or ICM.',
    ],
    actions: ['raise', 'call', 'fold'], actionEvs: { raise, call, fold: 0 }, assumptions: { ...input },
  }
}
