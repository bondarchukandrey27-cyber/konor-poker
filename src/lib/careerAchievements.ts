export interface CareerAchievement { id: string; title: string; description: string; earned: boolean; progress: number; target: number; rewardXp: number; collectionId?: string }

export function careerAchievements(stats: { hands: number; decisions: number; correctDecisions: number; completedTournaments?: number; byStreet?: Record<string, { decisions: number; correctDecisions: number }> }): CareerAchievement[] {
  const quality = stats.decisions ? stats.correctDecisions / stats.decisions : 0
  const street = (name: string, title: string): CareerAchievement => {
    const value = stats.byStreet?.[name]?.correctDecisions ?? 0
    return { id: `street-${name}`, title, description: `Complete ten quality ${name} decisions.`, earned: value >= 10, progress: Math.min(10, value), target: 10, rewardXp: 40, collectionId: `street-${name}` }
  }
  return [
    { id: 'first-hand', title: 'First hand', description: 'Complete your first recorded hand.', earned: stats.hands >= 1, progress: Math.min(1, stats.hands), target: 1, rewardXp: 10, collectionId: 'felt-academy' },
    { id: 'first-50', title: 'First 50 hands', description: 'Complete fifty recorded hands.', earned: stats.hands >= 50, progress: Math.min(50, stats.hands), target: 50, rewardXp: 75, collectionId: 'felt-pro' },
    { id: 'quality-streak', title: 'Quality streak', description: 'Reach twenty-five rated decisions with at least 70% quality.', earned: stats.decisions >= 25 && quality >= .7, progress: Math.min(25, stats.decisions), target: 25, rewardXp: 100, collectionId: 'champion-cards' },
    street('flop', 'Flop foundation'), street('turn', 'Turn discipline'), street('river', 'River clarity'),
    { id: 'first-tournament', title: 'First tournament', description: 'Finish one complete training tournament.', earned: (stats.completedTournaments ?? 0) >= 1, progress: Math.min(1, stats.completedTournaments ?? 0), target: 1, rewardXp: 120, collectionId: 'tournament-trophy' },
  ]
}
