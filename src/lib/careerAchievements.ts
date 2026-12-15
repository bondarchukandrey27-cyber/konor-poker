export interface CareerAchievement { id: string; title: string; description: string; earned: boolean; progress: number; target: number; rewardXp: number; collectionId?: string }
export interface CareerAchievementStats { hands: number; decisions: number; correctDecisions: number; completedTournaments?: number; byStreet?: Record<string, { decisions: number; correctDecisions: number }> }

export type AchievementLanguage = 'ua' | 'en'

export function mergeCareerAchievementStats(base: CareerAchievementStats, added: CareerAchievementStats): CareerAchievementStats {
  const streets = new Set([...Object.keys(base.byStreet ?? {}), ...Object.keys(added.byStreet ?? {})])
  return {
    hands: Math.max(0, base.hands) + Math.max(0, added.hands),
    decisions: Math.max(0, base.decisions) + Math.max(0, added.decisions),
    correctDecisions: Math.max(0, base.correctDecisions) + Math.max(0, added.correctDecisions),
    completedTournaments: Math.max(0, base.completedTournaments ?? 0) + Math.max(0, added.completedTournaments ?? 0),
    byStreet: Object.fromEntries([...streets].map((street) => [street, {
      decisions: (base.byStreet?.[street]?.decisions ?? 0) + (added.byStreet?.[street]?.decisions ?? 0),
      correctDecisions: (base.byStreet?.[street]?.correctDecisions ?? 0) + (added.byStreet?.[street]?.correctDecisions ?? 0),
    }])),
  }
}

export function newAchievementReward(stats: CareerAchievementStats, previouslyEarned: readonly string[] = []): { xp: number; ids: string[] } {
  const known = new Set(previouslyEarned)
  const newlyEarned = careerAchievements(stats).filter((item) => item.earned && !known.has(item.id))
  return { xp: newlyEarned.reduce((sum, item) => sum + item.rewardXp, 0), ids: newlyEarned.map((item) => item.id) }
}

export function careerAchievements(stats: CareerAchievementStats, language: AchievementLanguage = 'en'): CareerAchievement[] {
  const ua = language === 'ua'
  const copy = {
    firstHand: ua ? ['Перша роздача', 'Завершіть першу збережену роздачу.'] : ['First hand', 'Complete your first recorded hand.'],
    first50: ua ? ['Перші 50 роздач', 'Завершіть п’ятдесят збережених роздач.'] : ['First 50 hands', 'Complete fifty recorded hands.'],
    quality: ua ? ['Серія якісних рішень', 'Зробіть 25 оцінених рішень із якістю не нижче 70%.'] : ['Quality streak', 'Reach twenty-five rated decisions with at least 70% quality.'],
    flop: ua ? 'Основа флопу' : 'Flop foundation', turn: ua ? 'Дисципліна терну' : 'Turn discipline', river: ua ? 'Чіткість ріверу' : 'River clarity',
    tournament: ua ? ['Перший турнір', 'Завершіть один повний навчальний турнір.'] : ['First tournament', 'Finish one complete training tournament.'],
  } as const
  const quality = stats.decisions ? stats.correctDecisions / stats.decisions : 0
  const street = (name: string, title: string): CareerAchievement => {
    const value = stats.byStreet?.[name]?.correctDecisions ?? 0
    return { id: `street-${name}`, title, description: ua ? `Зробіть десять якісних рішень на ${name === 'flop' ? 'флопі' : name === 'turn' ? 'терні' : 'рівері'}.` : `Complete ten quality ${name} decisions.`, earned: value >= 10, progress: Math.min(10, value), target: 10, rewardXp: 40, collectionId: `street-${name}` }
  }
  return [
    { id: 'first-hand', title: copy.firstHand[0], description: copy.firstHand[1], earned: stats.hands >= 1, progress: Math.min(1, stats.hands), target: 1, rewardXp: 10, collectionId: 'felt-academy' },
    { id: 'first-50', title: copy.first50[0], description: copy.first50[1], earned: stats.hands >= 50, progress: Math.min(50, stats.hands), target: 50, rewardXp: 75, collectionId: 'felt-pro' },
    { id: 'quality-streak', title: copy.quality[0], description: copy.quality[1], earned: stats.decisions >= 25 && quality >= .7, progress: Math.min(25, stats.decisions), target: 25, rewardXp: 100, collectionId: 'champion-cards' },
    street('flop', copy.flop), street('turn', copy.turn), street('river', copy.river),
    { id: 'first-tournament', title: copy.tournament[0], description: copy.tournament[1], earned: (stats.completedTournaments ?? 0) >= 1, progress: Math.min(1, stats.completedTournaments ?? 0), target: 1, rewardXp: 120, collectionId: 'tournament-trophy' },
  ]
}
