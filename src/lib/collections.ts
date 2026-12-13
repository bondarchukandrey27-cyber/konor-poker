export interface CollectionItem {
  id: string
  title: string
  description: string
  unlocked: boolean
}

export type CollectionLanguage = 'ua' | 'en'

export function collectionsFor(stats: { xp: number; hands: number; completedTournaments: number }, language: CollectionLanguage = 'en'): CollectionItem[] {
  const xp = Number.isFinite(stats.xp) ? Math.max(0, stats.xp) : 0
  const hands = Number.isFinite(stats.hands) ? Math.max(0, stats.hands) : 0
  const tournaments = Number.isFinite(stats.completedTournaments) ? Math.max(0, stats.completedTournaments) : 0
  return language === 'ua' ? [
    { id: 'felt-academy', title: 'Академічний стіл', description: 'Завершіть першу роздачу.', unlocked: hands >= 1 },
    { id: 'felt-pro', title: 'Професійний стіл', description: 'Досягніть 2200 XP.', unlocked: xp >= 2200 },
    { id: 'champion-cards', title: 'Карти чемпіона', description: 'Завершіть п’ять турнірів.', unlocked: tournaments >= 5 },
    { id: 'tournament-trophy', title: 'Трофей турніру', description: 'Завершіть перший навчальний турнір.', unlocked: tournaments >= 1 },
  ] : [
    { id: 'felt-academy', title: 'Academy felt', description: 'Complete your first hand.', unlocked: hands >= 1 },
    { id: 'felt-pro', title: 'Pro felt', description: 'Reach 2,200 XP.', unlocked: xp >= 2200 },
    { id: 'champion-cards', title: 'Champion cards', description: 'Complete five tournaments.', unlocked: tournaments >= 5 },
    { id: 'tournament-trophy', title: 'Tournament trophy', description: 'Complete your first training tournament.', unlocked: tournaments >= 1 },
  ]
}
