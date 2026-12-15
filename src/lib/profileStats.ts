import { assessActionEv, assessModelEv, assessStrategyFrequency, type EvHistoryFields } from './strategyAssessment'
import { progressFromXp, xpForDecision, type PlayerRank } from './playerProgress'

export interface ProfileHistoryRow {
  id?: string | number
  created_at?: string
  is_correct: boolean | null
  hero_position: string | null
  actions: unknown
}

export interface StatBucket {
  hands: number
  gradedHands: number
  correctHands: number
  decisions: number
  correctDecisions: number
  partialDecisions: number
}

export interface ProfileStats extends StatBucket {
  accuracy: number | null
  byPosition: Record<string, StatBucket>
  byStreet: Record<string, StatBucket>
  archetype: PlayerArchetype
  actionCounts: { fold: number; call: number; raise: number; check: number; other: number }
  ratedDecisions: number
  ratingCounts: { green: number; yellow: number; red: number }
  creatureCounts: { fish: number; octopus: number; dolphin: number; barracuda: number; shark: number }
  evLossBb: number
  verifiedEvDecisions: number
  modelEvLossBb: number
  modelEvDecisions: number
  xp: number
  rank: PlayerRank
  dailyDecisions: number
  weeklyCorrectDecisions: number
}

export type ArchetypeName = 'developing' | 'maniac' | 'nit' | 'tag' | 'lag' | 'fish' | 'whale' | 'calling_station' | 'rock' | 'shark'
export interface PlayerArchetype { name: ArchetypeName; decisions: number; aggression: number | null; participation: number | null }

function emptyBucket(): StatBucket {
  return { hands: 0, gradedHands: 0, correctHands: 0, decisions: 0, correctDecisions: 0, partialDecisions: 0 }
}

function ensureBucket(map: Record<string, StatBucket>, key: string): StatBucket {
  return map[key] ??= emptyBucket()
}

export function computeProfileStats(rows: readonly ProfileHistoryRow[]): ProfileStats {
  const total = emptyBucket()
  const byPosition: Record<string, StatBucket> = {}
  const byStreet: Record<string, StatBucket> = {}
  const actionCounts = { fold: 0, call: 0, raise: 0, check: 0, other: 0 }
  const ratingCounts = { green: 0, yellow: 0, red: 0 }
  const creatureCounts = { fish: 0, octopus: 0, dolphin: 0, barracuda: 0, shark: 0 }
  let ratedDecisions = 0
  let evLossBb = 0
  let verifiedEvDecisions = 0
  let modelEvLossBb = 0
  let modelEvDecisions = 0
  let xp = 0
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const weekStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)))
  let dailyDecisions = 0
  let weeklyCorrectDecisions = 0

  for (const row of rows) {
    const position = row.hero_position || 'Unknown'
    const positionBucket = ensureBucket(byPosition, position)
    total.hands++
    positionBucket.hands++
    if (row.is_correct !== null) {
      total.gradedHands++
      positionBucket.gradedHands++
      if (row.is_correct) {
        total.correctHands++
        positionBucket.correctHands++
      }
    }

    if (!Array.isArray(row.actions)) continue
    for (const value of row.actions) {
      if (!value || typeof value !== 'object') continue
      const action = value as EvHistoryFields & { position?: unknown; grade?: unknown; street?: unknown; selected?: unknown; action?: unknown; action_kind?: unknown; rating_version?: unknown; strategy_frequency?: unknown; ev_loss_bb?: unknown }
      if (typeof action.position === 'string' && action.position !== position) continue
      const label = String(action.action_kind ?? action.selected ?? action.action ?? '').toLowerCase()
      const kind = /fold/.test(label) ? 'fold' : /call/.test(label) ? 'call' : /raise|bet|all.?in/.test(label) ? 'raise' : /check/.test(label) ? 'check' : 'other'
      actionCounts[kind]++
      const modeled = action.rating_version === 'model-ev-v1' || action.ev_source === 'preflop-full-hand-model'
        || action.ev_source === 'postflop-continuation-model'
      if (modeled && typeof action.ev_loss_bb === 'number' && Number.isFinite(action.ev_loss_bb)) {
        modelEvDecisions++
        modelEvLossBb += Math.max(0, action.ev_loss_bb)
      }
      if ((action.rating_version === 'strategy-frequency-v1' || action.rating_version === 'action-ev-v1' || action.rating_version === 'model-ev-v1') && (action.grade === 'correct' || action.grade === 'partial' || action.grade === 'wrong')) {
        ratedDecisions++
        const rating = action.grade === 'correct' ? 'green' : action.grade === 'partial' ? 'yellow' : 'red'
        ratingCounts[rating]++
        const savedFrequency = typeof action.strategy_frequency === 'number' ? action.strategy_frequency : null
        const frequency = savedFrequency !== null && savedFrequency > 1 ? savedFrequency / 100 : savedFrequency
        const assessment = action.rating_version === 'action-ev-v1'
          ? assessActionEv(action.action_evs, action.action_frequencies ?? [], action.selected_action ?? -1, action.decision_pot_bb ?? 0)
          : action.rating_version === 'model-ev-v1'
            ? assessModelEv(action.action_evs, action.selected_action ?? -1, action.decision_pot_bb ?? 0, action.ev_standard_errors_bb)
            : assessStrategyFrequency(frequency === null ? null : frequency * 100)
        if (assessment?.tier) creatureCounts[assessment.tier]++
        const loss = typeof action.ev_loss_bb === 'number' && Number.isFinite(action.ev_loss_bb) ? Math.max(0, action.ev_loss_bb) : undefined
        if (!modeled && action.rating_version === 'action-ev-v1' && assessment && loss !== undefined) {
          verifiedEvDecisions++
          evLossBb += loss
        }
        xp += xpForDecision(action.grade, loss, frequency ?? undefined)
      }
      if (action.grade !== 'correct' && action.grade !== 'partial' && action.grade !== 'wrong') continue
      const created = row.created_at ? new Date(row.created_at) : null
      if (created && !Number.isNaN(created.getTime())) {
        if (created.toISOString().slice(0, 10) === today) dailyDecisions++
        if (created >= weekStart && action.grade === 'correct') weeklyCorrectDecisions++
      }
      const street = typeof action.street === 'string' ? action.street.toLowerCase() : 'preflop'
      const streetBucket = ensureBucket(byStreet, street)
      for (const bucket of [total, positionBucket, streetBucket]) {
        bucket.decisions++
        if (action.grade === 'correct') bucket.correctDecisions++
        if (action.grade === 'partial') bucket.partialDecisions++
      }
    }
  }

  const decisions = Object.values(actionCounts).reduce((sum, count) => sum + count, 0)
  const aggression = decisions ? actionCounts.raise / (actionCounts.raise + actionCounts.call || 1) : null
  const participation = decisions ? (decisions - actionCounts.fold) / decisions : null
  let archetype: ArchetypeName = 'developing'
  if (decisions >= 100 && aggression !== null && participation !== null) {
    if (participation < 0.28 && aggression < 0.35) archetype = 'nit'
    else if (participation < 0.28 && aggression >= 0.35) archetype = 'rock'
    else if (participation >= 0.28 && participation < 0.5 && aggression >= 0.45) archetype = 'tag'
    else if (participation >= 0.5 && participation < 0.75 && aggression >= 0.5) archetype = 'lag'
    else if (participation >= 0.75 && aggression >= 0.7) archetype = 'maniac'
    else if (participation >= 0.75 && aggression < 0.3 && actionCounts.call / decisions > 0.4) archetype = 'calling_station'
    else if (participation >= 0.75 && aggression >= 0.35 && aggression < 0.7) archetype = 'whale'
    else if (participation >= 0.65 && aggression < 0.35) archetype = 'fish'
  }

  return {
    ...total,
    accuracy: total.decisions ? total.correctDecisions / total.decisions : null,
    byPosition,
    byStreet,
    actionCounts,
    ratedDecisions,
    ratingCounts,
    creatureCounts,
    evLossBb: Number(evLossBb.toFixed(2)),
    verifiedEvDecisions,
    modelEvLossBb: Number(modelEvLossBb.toFixed(2)),
    modelEvDecisions,
    xp,
    rank: progressFromXp(xp).rank,
    dailyDecisions,
    weeklyCorrectDecisions,
    archetype: { name: archetype, decisions, aggression, participation },
  }
}
