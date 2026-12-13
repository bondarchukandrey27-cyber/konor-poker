export interface CareerLocation { id: string; title: string; description: string; xp: number; tournaments: number; unlocked: boolean }

const LOCATIONS = [
  { id: 'academy', title: 'Academy', description: 'Learn the foundations with KONOR.', xp: 0, tournaments: 0 },
  { id: 'local-club', title: 'Local club', description: 'Build consistency across complete training tournaments.', xp: 500, tournaments: 1 },
  { id: 'regional', title: 'Regional circuit', description: 'Handle more complex positions and mixed strategies.', xp: 1200, tournaments: 3 },
  { id: 'international', title: 'International tour', description: 'Apply a stable process under tournament pressure.', xp: 2200, tournaments: 5 },
  { id: 'world-series', title: 'World series', description: 'Reach the highest verified training tier.', xp: 4000, tournaments: 10 },
] as const

export function careerWorld(xp: number, completedTournaments: number): CareerLocation[] {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0
  const safeTournaments = Number.isFinite(completedTournaments) ? Math.max(0, completedTournaments) : 0
  return LOCATIONS.map((location) => ({ ...location, unlocked: safeXp >= location.xp && safeTournaments >= location.tournaments }))
}

export const careerWorldLocations = LOCATIONS
