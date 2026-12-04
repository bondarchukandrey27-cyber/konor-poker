import { ALL_HANDS } from './hands'
import type { ActionWeights } from './range'

export const PREFLOP_ERROR_CATEGORIES = ['Overfold', 'Overcall', 'Overaggression', 'Underaggression', 'Too Tight Opening', 'Too Wide Opening', 'Incorrect Blind Defense', 'Incorrect Bluff', 'Incorrect Push/Fold'] as const
export type PreflopErrorCategory = (typeof PREFLOP_ERROR_CATEGORIES)[number]

export interface PreflopTrainingSituation {
  id: string
  chartId: string
  nodeKey: string
  hand: string
  stack: number
  players: number
  hero: string
  villain?: string
  scenario: string
  actionWeights: ActionWeights
  preferredAction: 'raise' | 'call' | 'fold'
  errorCategories: PreflopErrorCategory[]
  ev: { status: 'exact' | 'approximate' | 'unavailable'; source?: string }
  rangeModel: { type: 'gto' | 'pto'; adaptationReady: true; opponentProfiles: string[] }
}

export function preferredAction(weights: ActionWeights): PreflopTrainingSituation['preferredAction'] {
  return (['raise', 'call', 'fold'] as const).reduce((best, action) => weights[action] > weights[best] ? action : best, 'fold')
}

export function classifyPreflopErrors(situation: Pick<PreflopTrainingSituation, 'scenario' | 'hero' | 'actionWeights'>): PreflopErrorCategory[] {
  const out: PreflopErrorCategory[] = []
  const action = preferredAction(situation.actionWeights)
  if (situation.scenario === 'open' && action === 'fold') out.push('Too Tight Opening')
  if (situation.scenario === 'open' && action === 'raise' && situation.actionWeights.raise < 0.5) out.push('Too Wide Opening')
  if (situation.scenario === 'vs-3bet' && action === 'call') out.push('Overcall')
  if (situation.scenario === 'vs-3bet' && action === 'fold') out.push('Overfold')
  if ((situation.hero === 'BB' || situation.hero === 'SB') && action === 'fold') out.push('Incorrect Blind Defense')
  if (action === 'raise' && situation.actionWeights.raise < 0.5) out.push('Underaggression')
  return [...new Set(out)]
}

export function similarPreflopSituations(target: PreflopTrainingSituation, pool: readonly PreflopTrainingSituation[], limit = 5): PreflopTrainingSituation[] {
  return pool.filter((candidate) => candidate.id !== target.id && candidate.scenario === target.scenario && candidate.hero === target.hero && candidate.stack === target.stack && candidate.hand !== target.hand)
    .sort((a, b) => Math.abs(a.actionWeights.raise - target.actionWeights.raise) - Math.abs(b.actionWeights.raise - target.actionWeights.raise)).slice(0, Math.max(2, Math.min(5, limit)))
}

export function allHandLabels(): string[] { return ALL_HANDS.map((hand) => hand.label) }
