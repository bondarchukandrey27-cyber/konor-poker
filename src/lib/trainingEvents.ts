export type TrainingEventKind = 'bb-defense' | 'short-stack' | 'aggressor' | 'final-table'
export interface TrainingEvent { id: TrainingEventKind; title: string; description: string; focus: string; target: number; rewardXp: number; active: boolean }

/** Stable Monday-based UTC key shared by event progress readers and writers. */
export function trainingWeekKey(date = new Date()): string {
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - ((date.getUTCDay() + 6) % 7)))
  return monday.toISOString().slice(0, 10)
}

export function readTrainingEventProgress(storage: Pick<Storage, 'getItem' | 'setItem'>, eventId: string, date = new Date(), target = Number.MAX_SAFE_INTEGER): number {
  const key = `sharky-event-progress-v1:${eventId}:${trainingWeekKey(date)}`
  const legacyWeek = Math.floor(date.getTime() / (7 * 24 * 60 * 60 * 1000))
  const legacyKey = `sharky-event-progress-v1:${eventId}:${legacyWeek}`
  try {
    const currentRaw = storage.getItem(key)
    const current = currentRaw === null ? NaN : Number(currentRaw)
    if (Number.isFinite(current) && current >= 0) return Math.min(target, current)
    const legacyRaw = storage.getItem(legacyKey)
    const legacy = legacyRaw === null ? NaN : Number(legacyRaw)
    if (Number.isFinite(legacy) && legacy >= 0) {
      const migrated = Math.min(target, legacy)
      storage.setItem(key, String(migrated))
      return migrated
    }
  } catch { /* Event progress remains available in memory. */ }
  return 0
}

const EVENTS: Omit<TrainingEvent, 'active'>[] = [
  { id: 'bb-defense', title: 'BB Defense Week', description: 'Practice disciplined defence against late-position opens.', focus: 'BB', target: 8, rewardXp: 40 },
  { id: 'short-stack', title: 'Short Stack Sprint', description: 'Sharpen push/fold decisions at 5–10 BB.', focus: 'Push/Fold', target: 8, rewardXp: 40 },
  { id: 'aggressor', title: 'Against Aggression', description: 'Train responses to raises and 3-bets.', focus: '3-Bet', target: 8, rewardXp: 50 },
  { id: 'final-table', title: 'Final Table Focus', description: 'Review high-pressure tournament decisions.', focus: 'Tournament', target: 8, rewardXp: 60 },
]

export function trainingEvents(now = new Date()): TrainingEvent[] {
  const week = Math.floor(Date.parse(`${trainingWeekKey(now)}T00:00:00.000Z`) / (7 * 24 * 60 * 60 * 1000))
  const active = week % EVENTS.length
  return EVENTS.map((event, index) => ({ ...event, active: index === active }))
}

export const trainingEventCatalog = EVENTS
