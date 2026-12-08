export interface BossOpponent { id: string; nickname: string; title: string; description: string; requiredXp: number; requiredTournaments: number; unlocked: boolean }
export type BossActionWeights = { raise: number; call: number; fold: number }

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

export function bossIdForTrainingMode(mode: 'academy' | 'career' | 'duel' | 'rush' | 'exam'): 'range-architect' | 'pressure-engine' | 'final-table-fox' {
  return mode === 'academy' ? 'range-architect' : mode === 'career' || mode === 'rush' ? 'final-table-fox' : 'pressure-engine'
}

/** Educational exploit model, not a solver/GTO strategy. It modifies a supplied legal baseline only. */
export function bossActionWeights(bossId: string, base: BossActionWeights, context: { scenario: string; stack: number }): BossActionWeights {
  const bias = bossId === 'range-architect' ? { raise: .08, call: -.02 } : bossId === 'pressure-engine' ? { raise: .16, call: -.05 } : bossId === 'final-table-fox' ? { raise: .03, call: .08 } : { raise: 0, call: 0 }
  const stackFactor = context.stack <= 15 ? (bossId === 'pressure-engine' ? .04 : -.02) : 0
  const scenarioFactor = context.scenario === 'vs-3bet' ? .5 : 1
  const raise = Math.max(0, base.raise + bias.raise * scenarioFactor + stackFactor)
  const call = Math.max(0, base.call + bias.call * scenarioFactor)
  const total = raise + call
  return total >= 1 ? { raise: raise / total, call: call / total, fold: 0 } : { raise, call, fold: 1 - total }
}
