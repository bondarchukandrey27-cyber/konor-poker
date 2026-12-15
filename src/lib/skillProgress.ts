export type SkillId = 'fundamentals' | 'preflop' | 'postflop' | 'blind-defense' | 'three-bet' | 'bluff' | 'value' | 'opponent-reading' | 'tournament'

export interface SkillProgress { id: SkillId; title: string; decisions: number; quality: number | null; unlocked: boolean; percent: number }

type Bucket = { decisions: number; correctDecisions: number }

export function skillProgress(stats: { decisions: number; correctDecisions: number; byStreet?: Record<string, Bucket>; byPosition?: Record<string, Bucket> }): SkillProgress[] {
  const quality = (bucket?: Bucket): number | null => bucket && bucket.decisions > 0 ? Math.round(bucket.correctDecisions / bucket.decisions * 100) : null
  const total = Math.max(0, stats.decisions)
  const make = (id: SkillId, title: string, decisions: number, score: number | null, requirement: number): SkillProgress => ({ id, title, decisions, quality: score, unlocked: decisions >= requirement, percent: Math.min(100, Math.round(decisions / Math.max(1, requirement) * 100)) })
  const postflop = (stats.byStreet?.flop?.decisions ?? 0) + (stats.byStreet?.turn?.decisions ?? 0) + (stats.byStreet?.river?.decisions ?? 0)
  const blind = (stats.byPosition?.BB?.decisions ?? 0) + (stats.byPosition?.SB?.decisions ?? 0)
  return [
    make('fundamentals', 'Fundamentals', total, quality(stats), 10),
    make('preflop', 'Preflop', stats.byStreet?.preflop?.decisions ?? 0, quality(stats.byStreet?.preflop), 10),
    make('postflop', 'Postflop', postflop, quality({ decisions: postflop, correctDecisions: (stats.byStreet?.flop?.correctDecisions ?? 0) + (stats.byStreet?.turn?.correctDecisions ?? 0) + (stats.byStreet?.river?.correctDecisions ?? 0) }), 10),
    make('blind-defense', 'Blind defense', blind, quality({ decisions: blind, correctDecisions: (stats.byPosition?.BB?.correctDecisions ?? 0) + (stats.byPosition?.SB?.correctDecisions ?? 0) }), 8),
    make('three-bet', '3-bet', 0, null, 5), make('bluff', 'Bluff', 0, null, 5), make('value', 'Value', 0, null, 5),
    make('opponent-reading', 'Opponent reading', 0, null, 5), make('tournament', 'Tournament strategy', total, quality(stats), 50),
  ]
}
