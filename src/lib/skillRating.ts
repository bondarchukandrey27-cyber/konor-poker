export interface SkillRating { score: number; tier: 'developing' | 'steady' | 'advanced' | 'elite'; confidence: 'low' | 'medium' | 'high' }

export function skillRating(stats: { xp: number; decisions: number; correctDecisions: number }): SkillRating {
  const decisions = Math.max(0, stats.decisions)
  const quality = decisions ? Math.max(0, Math.min(1, stats.correctDecisions / decisions)) : 0
  const score = Math.round(Math.min(3000, Math.max(0, stats.xp * .35 + quality * 1200 + Math.min(decisions, 500) * 1.2)))
  const tier = score >= 2200 ? 'elite' : score >= 1500 ? 'advanced' : score >= 700 ? 'steady' : 'developing'
  const confidence = decisions >= 100 ? 'high' : decisions >= 25 ? 'medium' : 'low'
  return { score, tier, confidence }
}
