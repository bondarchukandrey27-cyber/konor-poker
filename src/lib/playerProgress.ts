export type PlayerRank = 'FISH' | 'OCTOPUS' | 'DOLPHIN' | 'BARRACUDA' | 'SHARK'

export interface PlayerProgress {
  xp: number
  rank: PlayerRank
  completedTournaments: number
  achievements: string[]
  lastRecommendation?: string
}

const RANKS: readonly { rank: PlayerRank; xp: number }[] = [
  { rank: 'FISH', xp: 0 }, { rank: 'OCTOPUS', xp: 250 }, { rank: 'DOLPHIN', xp: 700 },
  { rank: 'BARRACUDA', xp: 1400 }, { rank: 'SHARK', xp: 2500 },
]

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
