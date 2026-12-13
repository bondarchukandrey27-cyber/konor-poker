import type { PreflopTrainingSituation } from './preflopTraining'

export type PreflopDifficulty = 'fundamental' | 'complex' | 'borderline'

export interface PreflopClassification {
  difficulty: PreflopDifficulty
  boundaryScore: number
  strategyDistance: number
  tags: string[]
}

/**
 * Classifies a verified chart node without inventing solver data. The score is
 * derived only from the supplied action frequencies and scenario metadata.
 * It is used to order educational spots, never to change the strategy.
 */
export function classifyPreflopSituation(situation: Pick<PreflopTrainingSituation, 'scenario' | 'stack' | 'actionWeights' | 'hero' | 'villain'>): PreflopClassification {
  const weights = situation.actionWeights
  const values = [weights.raise, weights.call, weights.fold].filter((value) => Number.isFinite(value) && value >= 0)
  const max = values.length ? Math.max(...values) : 1
  const min = values.length ? Math.min(...values) : 0
  const spread = Math.max(0, max - min)
  const sorted = [...values].sort((a, b) => b - a)
  const gap = sorted.length > 1 ? sorted[0] - sorted[1] : 1
  const boundaryScore = Math.max(0, Math.min(1, (1 - gap) * .65 + (1 - spread) * .35))
  const strategyDistance = Math.abs(weights.raise - weights.fold) + Math.abs(weights.call - Math.min(weights.raise, weights.fold))
  const tags: string[] = [situation.scenario]
  if (situation.hero === 'BB' || situation.hero === 'SB') tags.push('blind-defense')
  if (situation.villain) tags.push(`vs-${situation.villain.toLowerCase()}`)
  if (situation.stack <= 15) tags.push('short-stack')
  else if (situation.stack <= 30) tags.push('medium-stack')
  else tags.push('deep-stack')
  const difficulty: PreflopDifficulty = boundaryScore >= .58 ? 'borderline' : max < .82 || gap < .35 ? 'complex' : 'fundamental'
  return { difficulty, boundaryScore, strategyDistance, tags }
}

export function prioritizePreflopSituations<T extends Pick<PreflopTrainingSituation, 'scenario' | 'stack' | 'actionWeights' | 'hero' | 'villain'>>(situations: readonly T[]): T[] {
  return situations.map((situation, index) => ({ situation, index, classification: classifyPreflopSituation(situation) }))
    .sort((a, b) => b.classification.boundaryScore - a.classification.boundaryScore || b.classification.strategyDistance - a.classification.strategyDistance || a.index - b.index)
    .map((item) => item.situation)
}

/** Order the verified pack around the active weekly event without changing
 * any chart weights. If the pack has no exact matches, keep the complete
 * difficult-first ordering so an event never blocks play. */
export function prioritizeForTrainingEvent<T extends Pick<PreflopTrainingSituation, 'id' | 'scenario' | 'stack' | 'actionWeights' | 'hero' | 'villain'>>(situations: readonly T[], eventId?: string): T[] {
  if (!eventId) return prioritizePreflopSituations(situations)
  const matches = situations.filter((situation) => matchesTrainingEvent(situation, eventId))
  if (!matches.length) return prioritizePreflopSituations(situations)
  const matchIds = new Set(matches.map((situation) => situation.id))
  return [...prioritizePreflopSituations(matches), ...prioritizePreflopSituations(situations.filter((situation) => !matchIds.has(situation.id)))]
}

export function matchesTrainingEvent(situation: Pick<PreflopTrainingSituation, 'scenario' | 'stack' | 'hero'>, eventId?: string): boolean {
  if (!eventId) return false
  if (eventId === 'bb-defense') return situation.hero === 'BB' || situation.hero === 'SB' || situation.scenario === 'bb-defense'
  if (eventId === 'short-stack') return situation.stack <= 10 || situation.scenario === 'push-fold'
  if (eventId === 'aggressor') return situation.scenario === 'vs-3bet' || situation.scenario === 'vs-4bet' || situation.scenario === 'vs-raise'
  if (eventId === 'final-table') return situation.stack <= 20 || situation.scenario === 'vs-raise'
  return false
}
