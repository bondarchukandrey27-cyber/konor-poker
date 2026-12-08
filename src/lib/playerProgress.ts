export type PlayerRank = 'FISH' | 'OCTOPUS' | 'DOLPHIN' | 'BARRACUDA' | 'SHARK'
export type CareerStage = 'novice' | 'amateur' | 'semi-pro' | 'professional' | 'elite' | 'world-champion'

export interface PlayerProgress {
  xp: number
  rank: PlayerRank
  completedTournaments: number
  achievements: string[]
  lastRecommendation?: string
}

export const XP_STORAGE_KEY = 'sharky-player-xp-v1'

export function readStoredXp(storage: Pick<Storage, 'getItem'>): number {
  try {
    const value = Number(storage.getItem(XP_STORAGE_KEY) ?? 0)
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : 0
  } catch { return 0 }
}

export function writeStoredXp(storage: Pick<Storage, 'setItem'>, xp: number): void {
  const safe = Number.isFinite(xp) && xp >= 0 ? Math.round(xp) : 0
  try { storage.setItem(XP_STORAGE_KEY, String(safe)) } catch { /* Browser storage may be unavailable. */ }
}

const RANKS: readonly { rank: PlayerRank; xp: number }[] = [
  { rank: 'FISH', xp: 0 }, { rank: 'OCTOPUS', xp: 250 }, { rank: 'DOLPHIN', xp: 700 },
  { rank: 'BARRACUDA', xp: 1400 }, { rank: 'SHARK', xp: 2500 },
]

const CAREER_STAGES: readonly { stage: CareerStage; xp: number }[] = [
  { stage: 'novice', xp: 0 }, { stage: 'amateur', xp: 500 }, { stage: 'semi-pro', xp: 1200 },
  { stage: 'professional', xp: 2200 }, { stage: 'elite', xp: 4000 }, { stage: 'world-champion', xp: 7000 },
]

export function careerStageForXp(xp: number): CareerStage {
  const safe = Number.isFinite(xp) ? Math.max(0, xp) : 0
  return [...CAREER_STAGES].reverse().find((item) => safe >= item.xp)?.stage ?? 'novice'
}

export const careerStageRequirements = CAREER_STAGES

export function rankForXp(xp: number): PlayerRank {
  return [...RANKS].reverse().find((item) => xp >= item.xp)?.rank ?? 'FISH'
}

export function xpForDecision(grade: 'correct' | 'partial' | 'wrong' | null, evLossBb?: number, frequency?: number): number {
  if (grade === 'wrong') return 0
  if (grade === 'partial') return evLossBb !== undefined && evLossBb <= 0.05 ? 5 : 3
  if (grade === 'correct') return frequency !== undefined && frequency < 0.9 ? 8 : 4
  return 0
}

export function progressFromXp(xp: number, completedTournaments = 0, achievements: string[] = []): PlayerProgress {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.round(xp)) : 0
  return { xp: safeXp, rank: rankForXp(safeXp), completedTournaments, achievements: [...new Set(achievements)] }
}

export function tournamentRecommendation(stats: { byStreet?: Record<string, { decisions: number; correctDecisions: number }>; byPosition?: Record<string, { decisions: number; correctDecisions: number }> }): string | null {
  const entries = Object.entries(stats.byStreet ?? {}).filter(([, value]) => value.decisions >= 3)
  const weakest = entries.sort((a, b) => a[1].correctDecisions / a[1].decisions - b[1].correctDecisions / b[1].decisions)[0]
  if (weakest) return `train:${weakest[0]}`
  const positions = Object.entries(stats.byPosition ?? {}).filter(([, value]) => value.decisions >= 3)
  const weakPosition = positions.sort((a, b) => a[1].correctDecisions / a[1].decisions - b[1].correctDecisions / b[1].decisions)[0]
  return weakPosition ? `train:${weakPosition[0]}` : null
}

export const rankRequirements = RANKS
