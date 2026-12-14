import { generateInteractiveMttHand, getMttHeroDecision, type MttHandSetup, type MttHandState, type MttRangeSets } from './mttHandSim'
import type { PreflopTrainingSituation } from './preflopTraining'
import type { Rng } from './cards'

export interface TrainingDealResult { hand: MttHandState; situation: PreflopTrainingSituation; attempts: number }

/** Keeps ordinary training strictly on situations not dealt in this user's cycle. */
export function filterUnseenTrainingSituations(pool: readonly PreflopTrainingSituation[], dealtIds: ReadonlySet<string>): PreflopTrainingSituation[] {
  return pool.filter((situation) => !dealtIds.has(situation.id))
}

/** Number of pack entries to try before reporting an un-dealable plan. */
export function trainingCandidateCount(plannedLength: number, poolLength: number): number {
  if (!Number.isInteger(poolLength) || poolLength <= 0) return 0
  if (!Number.isInteger(plannedLength) || plannedLength <= 0) return Math.min(24, poolLength)
  return Math.min(Math.min(plannedLength, 5), poolLength)
}

/** Uses a coprime stride for ordinary play so a large pack is sampled across
 * its scenarios/stacks instead of replaying its generated prefix. Corrective
 * plans pass `planned=true` and remain sequential/strict. */
export function nextTrainingPackIndex(cursor: number, length: number, planned = false): number {
  if (!Number.isInteger(length) || length <= 0) return 0
  const normalized = Math.max(0, Math.floor(cursor))
  return (planned ? normalized : Math.imul(normalized, 997)) % length
}

/** Deals a real, unique-card MTT state whose first hero decision matches the selected pack situation. */
export function dealPreflopTrainingSituation(situation: PreflopTrainingSituation, ranges: MttRangeSets, rng: Rng = Math.random, maxAttempts = 3000): TrainingDealResult | null {
  // A chart frequency is not an EV result. Never deal a user-facing spot
  // unless every exposed alternative has an explicit numeric provenance.
  if ((situation.ev.status !== 'exact' && situation.ev.status !== 'approximate') ||
      !situation.ev.source?.trim()) return null
  const setup: MttHandSetup = { players: situation.players as 6 | 8 | 9, rangeType: situation.rangeModel.type, seat: situation.hero as MttHandSetup['seat'], stacks: Array.from({ length: situation.players }, () => situation.stack) }
  for (let attempts = 1; attempts <= maxAttempts; attempts++) {
    let result: ReturnType<typeof generateInteractiveMttHand>
    try { result = generateInteractiveMttHand(setup, ranges, rng, 100) } catch { return null }
    const hero = result.hand.seats.find((seat) => seat.position === result.hand.hero)
    const decision = getMttHeroDecision(result.hand, setup, ranges)
    if (hero?.hand === situation.hand && decision?.scenario === situation.scenario && decision.position === situation.hero && decision.entry.id === situation.chartId) return { hand: result.hand, situation, attempts }
  }
  return null
}
