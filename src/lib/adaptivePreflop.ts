import type { PreflopTrainingSituation } from './preflopTraining'

export interface AdaptivePreflopEvent {
  situationId: string
  scenario: string
  position: string
  hand: string
  action: 'raise' | 'call' | 'fold'
  frequency: number
  exact: boolean
}

export interface AdaptivePreflopPlan {
  patternKey: string
  message: string
  samples: number
  opportunities: number
  errors: number
  similarSituationIds: string[]
  focusHands: string[]
  createdAt: number
}

export interface AdaptivePreflopProgress {
  events: AdaptivePreflopEvent[]
  completedPlans: AdaptivePreflopPlan[]
  plan?: AdaptivePreflopPlan
}

/**
 * Returns corrective situations that have not already been completed in the
 * user's ordinary cycle. Assigned IDs are preferred; when they were already
 * seen, replace them with fresh spots from the same scenario and position.
 */
export function unseenCorrectiveSituationIds(
  plan: AdaptivePreflopPlan,
  situations: readonly PreflopTrainingSituation[],
  dealtIds: ReadonlySet<string>,
  limit = 5,
): string[] {
  const assigned = situations.filter((item) => plan.similarSituationIds.includes(item.id) && !dealtIds.has(item.id))
  const [scenario, position] = plan.patternKey.split(':')
  const replacements = situations.filter((item) => item.scenario === scenario && item.hero === position && !dealtIds.has(item.id) && !plan.similarSituationIds.includes(item.id))
  return [...assigned, ...replacements].slice(0, Math.max(0, limit)).map((item) => item.id)
}

const MIN_WINDOW = 12
const MIN_OPPORTUNITIES = 6
const MIN_ERRORS = 3

export function analyzeAdaptivePreflop(events: readonly AdaptivePreflopEvent[], situations: readonly PreflopTrainingSituation[], now = Date.now()): AdaptivePreflopPlan | null {
  const exact = events.filter((event) => event.exact && Number.isFinite(event.frequency) && event.frequency >= 0)
  if (exact.length < MIN_WINDOW) return null
  const window = exact.slice(-MIN_WINDOW)
  const groups = new Map<string, AdaptivePreflopEvent[]>()
  for (const event of window) {
    const key = `${event.scenario}:${event.position}`
    groups.set(key, [...(groups.get(key) ?? []), event])
  }
  const candidate = [...groups.entries()].map(([patternKey, group]) => {
    const opportunities = group.length
    const errors = group.filter((event) => event.frequency <= 0).length
    return { patternKey, group, opportunities, errors }
  }).filter((item) => item.opportunities >= MIN_OPPORTUNITIES && item.errors >= MIN_ERRORS && item.errors / item.opportunities >= 0.4).sort((a, b) => b.errors / b.opportunities - a.errors / a.opportunities)[0]
  if (!candidate) return null
  const [scenario, position] = candidate.patternKey.split(':')
  const targetContinue = candidate.group.reduce((sum, event) => sum + event.frequency, 0) / candidate.group.length
  const similar = situations
    .filter((s) => s.scenario === scenario && s.hero === position && !candidate.group.some((event) => event.situationId === s.id))
    .sort((a, b) => Math.abs((a.actionWeights.raise + a.actionWeights.call) - targetContinue) - Math.abs((b.actionWeights.raise + b.actionWeights.call) - targetContinue))
    .slice(0, 5)
  const focusHands = [...new Set(candidate.group.filter((event) => event.frequency <= 0).map((event) => event.hand))]
  return { patternKey: candidate.patternKey, message: `KONOR помітив повторювану помилку у сценарії ${scenario} з позиції ${position}. Порівняй ці руки з чартом і зіграй кілька схожих ситуацій.`, samples: candidate.group.length, opportunities: candidate.opportunities, errors: candidate.errors, similarSituationIds: similar.map((s) => s.id), focusHands, createdAt: now }
}

export function recordAdaptiveEvent(progress: AdaptivePreflopProgress, event: AdaptivePreflopEvent, situations: readonly PreflopTrainingSituation[], now = Date.now()): AdaptivePreflopProgress {
  const events = [...progress.events, event].slice(-120)
  const plan = analyzeAdaptivePreflop(events, situations, now)
  return plan ? { ...progress, events, plan } : { ...progress, events }
}

export function planImproved(previous: AdaptivePreflopPlan, events: readonly AdaptivePreflopEvent[]): boolean {
  const relevant = events.filter((event) => `${event.scenario}:${event.position}` === previous.patternKey && event.exact && Number.isFinite(event.frequency) && event.frequency >= 0).slice(-12)
  if (relevant.length < MIN_OPPORTUNITIES) return false
  return relevant.filter((event) => event.frequency > 0).length >= Math.ceil(relevant.length * 0.6)
}
