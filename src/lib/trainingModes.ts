import type { PlayerCount } from './positions'

export type TrainingModeId = 'academy' | 'career' | 'duel' | 'rush' | 'exam'

export interface TrainingModeRules {
  players: PlayerCount
  stackBb: number | null
  eventId?: string
  coachHiddenUntilEnd: boolean
}

const RULES: Record<TrainingModeId, TrainingModeRules> = {
  academy: { players: 6, stackBb: 40, eventId: 'bb-defense', coachHiddenUntilEnd: false },
  career: { players: 8, stackBb: null, coachHiddenUntilEnd: false },
  duel: { players: 2, stackBb: 25, eventId: 'aggressor', coachHiddenUntilEnd: false },
  rush: { players: 6, stackBb: 10, eventId: 'short-stack', coachHiddenUntilEnd: false },
  exam: { players: 8, stackBb: 30, eventId: 'final-table', coachHiddenUntilEnd: true },
}

export function trainingModeRules(mode: TrainingModeId): TrainingModeRules {
  return RULES[mode]
}

export function modeStackOverrides(mode: TrainingModeId, players: PlayerCount): readonly number[] | undefined {
  const stack = RULES[mode].stackBb
  return stack === null ? undefined : Array.from({ length: players }, () => stack)
}
