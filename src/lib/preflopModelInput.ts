import type { WeightedOpponentHand } from './opponentModelEv'

/** Explicit inputs required before a chart-only preflop spot may receive Model EV. */
export interface PreflopModelInput {
  situationId: string
  potBb: number
  callCostBb: number
  effectiveStackBb: number
  opponentRange: readonly WeightedOpponentHand[]
  foldProbabilityByAction: Readonly<Record<string, number>>
  terminalPayoffs: Readonly<Record<string, { fold: number; win: number; tie: number; loss: number }>>
  continuationPolicy: string
}

export function validatePreflopModelInput(input: PreflopModelInput): string[] {
  const errors: string[] = []
  if (!input.situationId.trim()) errors.push('missing situation id')
  if (!Number.isFinite(input.potBb) || input.potBb <= 0) errors.push('potBb must be positive')
  if (!Number.isFinite(input.callCostBb) || input.callCostBb < 0) errors.push('callCostBb must be non-negative')
  if (!Number.isFinite(input.effectiveStackBb) || input.effectiveStackBb <= 0) errors.push('effectiveStackBb must be positive')
  if (input.callCostBb > input.effectiveStackBb) errors.push('callCostBb exceeds effective stack')
  if (input.opponentRange.length === 0) errors.push('opponent range is required')
  for (const [action, probability] of Object.entries(input.foldProbabilityByAction)) if (!Number.isFinite(probability) || probability < 0 || probability > 1) errors.push(`invalid fold probability for ${action}`)
  for (const [action, payoff] of Object.entries(input.terminalPayoffs)) if ([payoff.fold, payoff.win, payoff.tie, payoff.loss].some((value) => !Number.isFinite(value))) errors.push(`invalid terminal payoff for ${action}`)
  if (!input.continuationPolicy.trim()) errors.push('continuation policy is required')
  return errors
}
