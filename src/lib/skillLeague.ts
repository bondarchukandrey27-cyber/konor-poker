import type { SkillRating } from './skillRating'

export type LeagueDivision = 'training' | 'club' | 'regional' | 'international' | 'elite'

export function leagueDivision(rating: SkillRating): LeagueDivision {
  if (rating.confidence === 'low') return 'training'
  if (rating.score >= 2200) return 'elite'
  if (rating.score >= 1500) return 'international'
  if (rating.score >= 700) return 'regional'
  return 'club'
}

export function leagueLabel(division: LeagueDivision, language: 'ua' | 'en'): string {
  const labels = { training: ['Навчальна ліга', 'Training league'], club: ['Клубна ліга', 'Club league'], regional: ['Регіональна ліга', 'Regional league'], international: ['Міжнародна ліга', 'International league'], elite: ['Елітна ліга', 'Elite league'] } as const
  return labels[division][language === 'ua' ? 0 : 1]
}
