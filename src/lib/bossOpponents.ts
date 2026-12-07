export interface BossOpponent { id: string; nickname: string; title: string; description: string; requiredXp: number; requiredTournaments: number; unlocked: boolean }

const BOSSES = [
  { id: 'range-architect', nickname: 'The Architect', title: 'Range Architect', description: 'Tests disciplined range construction across positions.', requiredXp: 1200, requiredTournaments: 3 },
  { id: 'pressure-engine', nickname: 'Pressure Engine', title: 'Pressure Engine', description: 'Tests decisions against sustained aggression.', requiredXp: 2200, requiredTournaments: 5 },
  { id: 'final-table-fox', nickname: 'Final Table Fox', title: 'Final Table Fox', description: 'Tests consistency in high-complexity tournament spots.', requiredXp: 4000, requiredTournaments: 10 },
] as const

export function bossOpponents(xp: number, completedTournaments: number): BossOpponent[] {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0
  const safeTournaments = Number.isFinite(completedTournaments) ? Math.max(0, completedTournaments) : 0
  return BOSSES.map((boss) => ({ ...boss, unlocked: safeXp >= boss.requiredXp && safeTournaments >= boss.requiredTournaments }))
}

export const bossCatalog = BOSSES
