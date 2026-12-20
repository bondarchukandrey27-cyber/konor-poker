import { positionsFor, type PlayerCount, type Position } from './positions'
import { trainingModeRules, type TrainingModeId } from './trainingModes'

export interface TournamentGroup {
  handIds: string[]
  tags?: string[]
}

export interface TournamentCatalog {
  version: 1
  sourceCount: number
  handSize: 50
  groups: Record<string, TournamentGroup[]>
}

export interface TournamentSelection {
  key: string
  cursor: number
  number: number
  handNumber: number
  handCount: number
  handId: string
  names: Partial<Record<Position, string>>
}

export interface TournamentProgress {
  hands: Record<string, { correct: number; partial: number; wrong: number; result: string; evLossBb?: number; byStreet?: Record<string, { decisions: number; correct: number; wrong: number }>; byPosition?: Record<string, { decisions: number; correct: number; wrong: number }>; errors?: string[] }>
  completedAt?: string
  xp?: number
  rank?: string
}

export function tournamentProgressKey(selection: TournamentSelection): string {
  return `sharky-mtt-tournament-progress-v1:${selection.key}:${selection.number}`
}

export function readTournamentProgress(storage: Pick<Storage, 'getItem'>, selection: TournamentSelection): TournamentProgress {
  try {
    const parsed = JSON.parse(storage.getItem(tournamentProgressKey(selection)) ?? '{}') as TournamentProgress
    return parsed && parsed.hands && typeof parsed.hands === 'object' ? parsed : { hands: {} }
  } catch { return { hands: {} } }
}

export interface TournamentHandMetrics {
  evLossBb?: number
  decisions?: readonly { street?: string; position?: string; grade?: string | null; selected?: string; expected?: string }[]
}

export function recordTournamentHand(storage: Pick<Storage, 'getItem' | 'setItem'>, selection: TournamentSelection, grades: readonly (string | null)[], result: string, metrics?: TournamentHandMetrics): TournamentProgress {
  const progress = readTournamentProgress(storage, selection)
  if (progress.hands[selection.handId]) return progress
  const byStreet: NonNullable<TournamentProgress['hands'][string]['byStreet']> = {}
  const byPosition: NonNullable<TournamentProgress['hands'][string]['byPosition']> = {}
  const errors: string[] = []
  for (const item of metrics?.decisions ?? []) {
    const street = item.street ?? 'preflop'
    const position = item.position ?? 'Unknown'
    for (const [bucket, key] of [[byStreet, street], [byPosition, position]] as const) {
      bucket[key] ??= { decisions: 0, correct: 0, wrong: 0 }
      bucket[key].decisions++
      if (item.grade === 'correct') bucket[key].correct++
      if (item.grade === 'wrong') bucket[key].wrong++
    }
    if (item.grade === 'wrong' && item.selected) errors.push(item.selected)
  }
  progress.hands[selection.handId] = {
    correct: grades.filter((grade) => grade === 'correct').length,
    partial: grades.filter((grade) => grade === 'partial').length,
    wrong: grades.filter((grade) => grade === 'wrong').length,
    result, evLossBb: metrics?.evLossBb, byStreet, byPosition, errors,
  }
  if (selection.handNumber === selection.handCount) progress.completedAt = new Date().toISOString()
  storage.setItem(tournamentProgressKey(selection), JSON.stringify(progress))
  return progress
}

export function tournamentTotals(progress: TournamentProgress) {
  const hands = Object.values(progress.hands)
  return { played: hands.length, correct: hands.reduce((sum, hand) => sum + hand.correct, 0),
    partial: hands.reduce((sum, hand) => sum + hand.partial, 0), wrong: hands.reduce((sum, hand) => sum + hand.wrong, 0),
    folds: hands.filter((hand) => hand.result === 'hero-fold').length }
}

const NAMES = ['Mira', 'Leon', 'Nika', 'Omar', 'Luna', 'Ivo', 'Tara', 'Kai', 'Sasha']
const TOURNAMENT_NAMES = [
  'WSOP Main Event', 'WPT World Championship', 'European Poker Tour (EPT)',
  'Triton Super High Roller Series', 'Irish Poker Open', 'Asian Poker Tour (APT)',
  'PokerGO Tour', 'PCA Main Event', 'WSOP Europe', 'WSOP Paradise',
  'Poker Masters', 'US Poker Open', 'PokerStars Sunday Million', 'WCOOP', 'SCOOP',
] as const
let pendingCatalog: Promise<TournamentCatalog> | null = null

export function tournamentName(number: number): string {
  return TOURNAMENT_NAMES[(Math.max(1, number) - 1) % TOURNAMENT_NAMES.length]
}


export function tournamentKey(players: PlayerCount, seat: Position | 'random'): string {
  return `${players}:${seat}`
}

export function tournamentStorageKey(key: string): string {
  return `sharky-mtt-tournament-v1:${key}`
}

export function readTournamentCursor(storage: Pick<Storage, 'getItem'>, key: string): number {
  try {
    const raw = storage.getItem(tournamentStorageKey(key))
    const value = raw === null ? 0 : Number(raw)
    return Number.isSafeInteger(value) && value >= 0 ? value : 0
  } catch {
    return 0
  }
}

function matchesTrainingEvent(handId: string, eventId?: string): boolean {
  if (!eventId) return true
  if (eventId === 'bb-defense') return /-bb-/.test(handId)
  if (eventId === 'short-stack') return /^mtt-(5|10)-/.test(handId)
  if (eventId === 'aggressor') return /-(btn|sb|bb)-/.test(handId)
  if (eventId === 'final-table') return /^mtt-(5|10)-/.test(handId) && /-(bb|sb|btn)-/.test(handId)
  return false
}

export function tournamentHandCount(catalog: TournamentCatalog, key: string, eventId?: string): number {
  const groups = catalog.groups[key] ?? []
  return groups.reduce((total, group) => total + group.handIds.filter((handId) => !eventId || group.tags?.includes(eventId) || matchesTrainingEvent(handId, eventId)).length, 0)
}

export function selectTournamentHand(catalog: TournamentCatalog, players: PlayerCount, seat: Position | 'random', cursor: number, eventId?: string): TournamentSelection | null {
  const key = tournamentKey(players, seat)
  const groups = catalog.groups[key]
  if (!groups?.length || catalog.version !== 1 || catalog.handSize !== 50) return null
  const eventGroups = eventId
    ? groups.map((group) => ({ ...group, handIds: group.handIds.filter((handId) => group.tags?.includes(eventId) || matchesTrainingEvent(handId, eventId)) })).filter((group) => group.handIds.length > 0)
    : groups
  const usableGroups = eventGroups.length ? eventGroups : groups
  const total = usableGroups.reduce((sum, group) => sum + group.handIds.length, 0)
  if (total === 0) return null
  // A completed deck is terminal. Do not silently wrap to the first hand;
  // callers can explicitly start a new cycle after showing the user a result.
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor >= total) return null
  const eventOffset = eventId === 'bb-defense' ? 1 : eventId === 'short-stack' ? 2 : eventId === 'aggressor' ? 3 : eventId === 'final-table' ? 4 : 0
  const safeCursor = Number.isSafeInteger(cursor) && cursor >= 0 ? (cursor + eventOffset) % total : eventOffset % total
  let remaining = safeCursor
  for (let index = 0; index < usableGroups.length; index++) {
    const group = usableGroups[index]
    if (remaining >= group.handIds.length) {
      remaining -= group.handIds.length
      continue
    }
    const handNumber = remaining + 1
    const number = index + 1
    const positions = positionsFor(players)
    const names = Object.fromEntries(positions.map((position, seatIndex) => [position, NAMES[(seatIndex + number - 1) % NAMES.length]])) as Partial<Record<Position, string>>
    const handId = group.handIds[remaining]
    return {
      key, cursor: safeCursor, number, handNumber, handCount: group.handIds.length, handId,
      names,
    }
  }
  return null
}

/** Weekly challenges are optional objectives, not filters on the normal MTT deck. */
export function selectModeTournamentHand(catalog: TournamentCatalog, players: PlayerCount, seat: Position | 'random', cursor: number, mode: TrainingModeId): TournamentSelection | null {
  return selectTournamentHand(catalog, players, seat, cursor, trainingModeRules(mode).eventId)
}

export function nextTournamentCursor(catalog: TournamentCatalog, key: string, cursor: number): number {
  const total = catalog.groups[key]?.reduce((sum, group) => sum + group.handIds.length, 0) ?? 0
  return total ? Math.min(total, Math.max(0, cursor) + 1) : 0
}

export function loadMttTournamentCatalog(): Promise<TournamentCatalog> {
  if (!pendingCatalog) {
    pendingCatalog = fetch('/mtt-tournaments/catalog.json').then(async (response) => {
      if (!response.ok) throw new Error(`Could not load tournament catalog (${response.status}).`)
      const catalog = await response.json() as TournamentCatalog
      if (catalog.version !== 1 || catalog.handSize !== 50 || catalog.sourceCount !== 1100) throw new Error('Invalid tournament catalog.')
      return catalog
    }).catch((error) => {
      pendingCatalog = null
      throw error
    })
  }
  return pendingCatalog
}
