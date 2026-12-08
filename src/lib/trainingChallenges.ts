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
}

export type ChallengeLanguage = 'ua' | 'en'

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
    { id: `daily-decisions:${key}`, period: 'daily', title: ua ? 'Щоденні рішення' : 'Daily decisions', description: ua ? 'Виконайте п’ять оцінених рішень.' : 'Complete five rated decisions.', target: dailyTarget, progress: dailyProgress, completed: dailyProgress >= dailyTarget, stage },
    { id: `weekly-quality:${weekKey(date)}`, period: 'weekly', title: ua ? 'Якість тижня' : 'Weekly quality', description: ua ? 'Наберіть двадцять правильних рішень.' : 'Accumulate twenty correct decisions.', target: weeklyTarget, progress: weeklyProgress, completed: weeklyProgress >= weeklyTarget, stage },
    { id: `focus:${key}`, period: 'daily', title: ua ? `Фокус: ${streetLabel[street] ?? street}` : `Focus: ${street}`, description: ua ? `Перегляньте рішення на ${streetLabel[street] ?? street}; результат роздачі не враховується.` : `Review decisions on ${street}; no result-based scoring.`, target: 1, progress: stats.byStreet?.[street]?.decisions ? 1 : 0, completed: Boolean(stats.byStreet?.[street]?.decisions), stage },
  ]
}
