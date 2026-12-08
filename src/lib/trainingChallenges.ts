import type { CareerStage } from './playerProgress'

export interface TrainingChallenge {
  id: string
  period: 'daily' | 'weekly'
  title: string
  description: string
  target: number
  progress: number
  completed: boolean
  stage: CareerStage
  rewardXp?: number
}

export type ChallengeLanguage = 'ua' | 'en'

export interface ChallengeProgressState { day: string; week: string; dailyDecisions: number; weeklyCorrectDecisions: number; focusDays: string[]; rewardedIds: string[] }
export const CHALLENGE_PROGRESS_KEY = 'sharky-training-challenges-v1'

function dayKey(date: Date): string { return date.toISOString().slice(0, 10) }
function weekKey(date: Date): string {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - ((date.getUTCDay() + 6) % 7)))
  return start.toISOString().slice(0, 10)
}

/** Deterministic, non-destructive challenges derived from verified saved decisions. */
export function challengesFor(date: Date, stats: { decisions: number; correctDecisions: number; dailyDecisions?: number; weeklyCorrectDecisions?: number; byStreet?: Record<string, { decisions: number; correctDecisions: number }> }, stage: CareerStage, language: ChallengeLanguage = 'en'): TrainingChallenge[] {
  const key = dayKey(date)
  const dailyTarget = 5
  const weeklyTarget = 20
  const dailyProgress = Math.min(dailyTarget, Math.max(0, stats.dailyDecisions ?? stats.decisions))
  const weeklyProgress = Math.min(weeklyTarget, Math.max(0, stats.weeklyCorrectDecisions ?? stats.correctDecisions))
  const street = Object.entries(stats.byStreet ?? {}).sort((a, b) => a[1].correctDecisions / Math.max(1, a[1].decisions) - b[1].correctDecisions / Math.max(1, b[1].decisions))[0]?.[0] ?? 'flop'
  const ua = language === 'ua'
  const streetLabel: Record<string, string> = { preflop: 'префлоп', flop: 'флоп', turn: 'терн', river: 'рівер' }
  return [
    { id: `daily-decisions:${key}`, period: 'daily', title: ua ? 'Щоденні рішення' : 'Daily decisions', description: ua ? 'Виконайте п’ять оцінених рішень.' : 'Complete five rated decisions.', target: dailyTarget, progress: dailyProgress, completed: dailyProgress >= dailyTarget, rewardXp: 20, stage },
    { id: `weekly-quality:${weekKey(date)}`, period: 'weekly', title: ua ? 'Якість тижня' : 'Weekly quality', description: ua ? 'Наберіть двадцять правильних рішень.' : 'Accumulate twenty correct decisions.', target: weeklyTarget, progress: weeklyProgress, completed: weeklyProgress >= weeklyTarget, rewardXp: 100, stage },
    // Focus is informational until a verified weakest-street profile is
    // available. Do not advertise XP that the local reward ledger cannot
    // safely grant from a generic decision.
    { id: `focus:${key}`, period: 'daily', title: ua ? `Фокус: ${streetLabel[street] ?? street}` : `Focus: ${street}`, description: ua ? `Перегляньте рішення на ${streetLabel[street] ?? street}; нагорода з’явиться після підтвердження слабкої теми.` : `Review decisions on ${street}; a reward appears only after a verified weakness is available.`, target: 1, progress: stats.byStreet?.[street]?.decisions ? 1 : 0, completed: Boolean(stats.byStreet?.[street]?.decisions), stage },
  ]
}

export function readChallengeProgress(storage: Pick<Storage, 'getItem'>, date = new Date()): ChallengeProgressState {
  const day = dayKey(date); const week = weekKey(date)
  try {
    const parsed = JSON.parse(storage.getItem(CHALLENGE_PROGRESS_KEY) ?? 'null') as Partial<ChallengeProgressState> | null
    return {
      day, week,
      dailyDecisions: parsed?.day === day ? Math.max(0, Number(parsed.dailyDecisions) || 0) : 0,
      weeklyCorrectDecisions: parsed?.week === week ? Math.max(0, Number(parsed.weeklyCorrectDecisions) || 0) : 0,
      focusDays: Array.isArray(parsed?.focusDays) ? parsed!.focusDays!.filter((value): value is string => typeof value === 'string').slice(-30) : [],
      rewardedIds: Array.isArray(parsed?.rewardedIds) ? parsed!.rewardedIds!.filter((value): value is string => typeof value === 'string').slice(-100) : [],
    }
  } catch {
    return { day, week, dailyDecisions: 0, weeklyCorrectDecisions: 0, focusDays: [], rewardedIds: [] }
  }
}

export function recordChallengeDecision(storage: Pick<Storage, 'getItem' | 'setItem'>, date: Date, grade: 'correct' | 'partial' | 'wrong' | null, street: string): { state: ChallengeProgressState; rewardXp: number; completedIds: string[] } {
  void street
  const state = readChallengeProgress(storage, date)
  if (grade !== null) state.dailyDecisions += 1
  if (grade === 'correct') state.weeklyCorrectDecisions += 1
  // Focus is selected from the verified profile weakness and cannot be
  // awarded from a generic local hand without knowing that target street.
  const dailyId = `daily-decisions:${state.day}`; const weeklyId = `weekly-quality:${state.week}`
  const candidates: Array<readonly [string, number] | null> = [
    state.dailyDecisions >= 5 ? [dailyId, 20] as readonly [string, number] : null,
    state.weeklyCorrectDecisions >= 20 ? [weeklyId, 100] as readonly [string, number] : null,
  ].filter((item): item is readonly [string, number] => item !== null)
  const available = candidates.filter((item): item is readonly [string, number] => item !== null)
  const fresh = available.filter(([id]) => !state.rewardedIds.includes(id))
  state.rewardedIds.push(...fresh.map(([id]) => id))
  try { storage.setItem(CHALLENGE_PROGRESS_KEY, JSON.stringify(state)) } catch { /* In-memory progress and reward remain valid for this hand. */ }
  return { state, rewardXp: fresh.reduce((sum, [, xp]) => sum + xp, 0), completedIds: fresh.map(([id]) => id) }
}
