import { positionsFor, type PlayerCount, type Position } from './positions'

export type TournamentStage = 'preflop' | 'flop' | 'turn' | 'river'
export type TournamentNoteKind = 'blind_call' | 'late_open' | 'preflop_open' | 'preflop_fold' | `${'flop' | 'turn' | 'river'}_${'bet' | 'check' | 'call'}`

export interface TournamentNote {
  id: string
  triggerHand: number
  handId: string
  position: Position
  kind: TournamentNoteKind
  stage: TournamentStage
  hits: number
  observed: number
  evidenceIds: string[]
  preparedScouting?: true
}

export interface TournamentGroup {
  handIds: string[]
  notes: TournamentNote[]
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
  note: TournamentNote | null
  names: Partial<Record<Position, string>>
}

export interface TournamentJournalEntry {
  id: string
  key: string
  number: number
  handNumber: number
  handCount: number
  playerName: string
  playerId: string
  note: TournamentNote
}

export interface TournamentProgress {
  hands: Record<string, { correct: number; partial: number; wrong: number; result: string }>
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

export function recordTournamentHand(storage: Pick<Storage, 'getItem' | 'setItem'>, selection: TournamentSelection, grades: readonly (string | null)[], result: string): TournamentProgress {
  const progress = readTournamentProgress(storage, selection)
  if (progress.hands[selection.handId]) return progress
  progress.hands[selection.handId] = {
    correct: grades.filter((grade) => grade === 'correct').length,
    partial: grades.filter((grade) => grade === 'partial').length,
    wrong: grades.filter((grade) => grade === 'wrong').length,
    result,
  }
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
const JOURNAL_KEY = 'sharky-mtt-opponent-notes-v1'
let pendingCatalog: Promise<TournamentCatalog> | null = null

export function tournamentName(number: number): string {
  return TOURNAMENT_NAMES[(Math.max(1, number) - 1) % TOURNAMENT_NAMES.length]
}

export function tournamentGroupNotes(catalog: TournamentCatalog | null, selection: TournamentSelection | null): TournamentNote[] {
  return selection ? catalog?.groups[selection.key]?.[selection.number - 1]?.notes ?? [] : []
}

export function tournamentPlayerId(selection: Pick<TournamentSelection, 'key' | 'number'>, position: Position): string {
  return `${selection.key}:tournament-${selection.number}:player-${position}`
}

export function revealedTournamentNotes(notes: readonly TournamentNote[], handNumber: number, currentNoteId?: string): TournamentNote[] {
  return notes.filter((note) => note.triggerHand < handNumber || (note.triggerHand === handNumber && note.id === currentNoteId))
}

export function tournamentNoteLabel(kind: TournamentNoteKind, language: 'en' | 'ua'): { short: string; color: string } {
  if (kind === 'late_open') return { short: language === 'ua' ? 'Відкриття' : 'Opens', color: '#f2c94c' }
  if (kind === 'preflop_open') return { short: language === 'ua' ? 'Рейзи' : 'Raises', color: '#f2c94c' }
  if (kind === 'preflop_fold') return { short: language === 'ua' ? 'Фолди' : 'Folds', color: '#85d5a6' }
  if (kind === 'blind_call' || kind.endsWith('_call')) return { short: language === 'ua' ? 'Коли' : 'Calls', color: '#67b7ff' }
  if (kind.endsWith('_bet')) return { short: language === 'ua' ? 'Агресія' : 'Aggression', color: '#fa8c70' }
  return { short: language === 'ua' ? 'Чеки' : 'Checks', color: '#85d5a6' }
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

export function readTournamentJournal(storage: Pick<Storage, 'getItem'>): TournamentJournalEntry[] {
  try {
    const value = JSON.parse(storage.getItem(JOURNAL_KEY) ?? '[]') as unknown
    return Array.isArray(value) ? value.filter((entry): entry is TournamentJournalEntry =>
      !!entry && typeof entry === 'object' && typeof entry.id === 'string' &&
      typeof entry.playerName === 'string' && typeof entry.note?.kind === 'string')
      .map((entry) => ({ ...entry, playerId: entry.playerId ?? tournamentPlayerId(entry, entry.note.position) })) : []
  } catch {
    return []
  }
}

export function rememberTournamentNote(storage: Pick<Storage, 'getItem' | 'setItem'>, selection: TournamentSelection, note: TournamentNote): void {
  const id = `${selection.key}:${selection.number}:${note.id}`
  const entries = readTournamentJournal(storage)
  if (entries.some((entry) => entry.id === id)) return
  entries.unshift({ id, key: selection.key, number: selection.number, handNumber: selection.handNumber, handCount: selection.handCount,
    playerId: tournamentPlayerId(selection, note.position), playerName: selection.names[note.position] ?? note.position, note })
  storage.setItem(JOURNAL_KEY, JSON.stringify(entries))
}

export function selectTournamentHand(catalog: TournamentCatalog, players: PlayerCount, seat: Position | 'random', cursor: number): TournamentSelection | null {
  const key = tournamentKey(players, seat)
  const groups = catalog.groups[key]
  if (!groups?.length || catalog.version !== 1 || catalog.handSize !== 50) return null
  const total = groups.reduce((sum, group) => sum + group.handIds.length, 0)
  if (total === 0) return null
  const safeCursor = Number.isSafeInteger(cursor) && cursor >= 0 ? cursor % total : 0
  let remaining = safeCursor
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index]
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
      note: group.notes.find((note) => note.triggerHand === handNumber && note.handId === handId) ?? null,
      names,
    }
  }
  return null
}

export function nextTournamentCursor(catalog: TournamentCatalog, key: string, cursor: number): number {
  const total = catalog.groups[key]?.reduce((sum, group) => sum + group.handIds.length, 0) ?? 0
  return total ? (cursor + 1) % total : 0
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

export function tournamentNoteCopy(note: TournamentNote, name: string, language: 'en' | 'ua'): { observation: string; advice: string } {
  const street = note.stage
  const uaStreet = { preflop: 'префлопі', flop: 'флопі', turn: 'терні', river: 'рівері' }[street]
  const enStreet = street
  const count = `${note.hits}/${note.observed}`
  const enSample = note.preparedScouting ? 'saved' : 'earlier'
  const uaSample = note.preparedScouting ? 'збережених' : 'попередніх'
  if (note.kind === 'blind_call') return language === 'ua'
    ? { observation: `${name} колював рейз із ${note.position} у ${count} ${uaSample} ситуацій.`, advice: 'Враховуй діапазон захисту блайнда, але рішення та розмір ставки звіряй з поточним Solver-вузлом.' }
    : { observation: `${name} called a raise from ${note.position} in ${count} ${enSample} spots.`, advice: 'Account for a defended blind range, while keeping the current Solver decision and sizing as your baseline.' }
  if (note.kind === 'late_open') return language === 'ua'
    ? { observation: `${name} відкривав торги з ${note.position} у ${count} ${uaSample} можливостей.`, advice: 'Пізнє відкриття може мати широкий діапазон. Звір свою руку з поточним префлоп-чартом; не розширюй кол автоматично.' }
    : { observation: `${name} opened from ${note.position} in ${count} ${enSample} opportunities.`, advice: 'Late-position opens can be wide. Compare your hand with the current preflop chart; do not widen calls automatically.' }
  if (note.kind === 'preflop_open') return language === 'ua'
    ? { observation: `${name} відкривав торги з ${note.position} у ${count} збережених ситуацій.`, advice: 'Враховуй частоту відкриття, а рішення проти рейзу звіряй із поточним префлоп-чартом.' }
    : { observation: `${name} opened from ${note.position} in ${count} saved spots.`, advice: 'Use the opening tendency as context, and compare your response with the current preflop chart.' }
  if (note.kind === 'preflop_fold') return language === 'ua'
    ? { observation: `${name} фолдив на рейз із ${note.position} у ${count} збережених ситуацій.`, advice: 'Частота фолду допомагає оцінити тиск рейзом, але не замінює точну стратегію для цієї руки.' }
    : { observation: `${name} folded to a raise from ${note.position} in ${count} saved spots.`, advice: 'The fold tendency helps frame a raise, but use the current hand strategy for your decision.' }

  const action = note.kind.split('_')[1]
  const enVerb = action === 'bet' ? 'bet' : action === 'check' ? 'checked' : 'called a bet'
  const uaVerb = action === 'bet' ? 'ставив' : action === 'check' ? 'чекав' : 'колював ставку'
  const observation = language === 'ua'
    ? `${name} ${uaVerb} на ${uaStreet} у ${count} ${uaSample} можливостей.`
    : `${name} ${enVerb} on the ${enStreet} in ${count} ${enSample} opportunities.`
  const advice = action === 'bet'
    ? language === 'ua'
      ? 'Плануй відповідь за бордом, ціною колу й точним EV; повторення ставки саме по собі не доводить силу руки.'
      : 'Plan your response using the board, call price and exact EV; a repeated bet alone does not prove a strong hand.'
    : action === 'check'
      ? language === 'ua'
        ? 'Чек не доводить слабкість. Обирай добір і блефи за поточним Solver-вузлом.'
        : 'A check does not prove weakness. Keep value bets and bluffs tied to the current Solver node.'
      : language === 'ua'
        ? 'Після колу враховуй можливі продовження опонента; звіряй добір і блефи з точним Solver EV.'
        : 'After a call, account for the hands that continue; choose value bets and bluffs using exact Solver EV.'
  return { observation, advice }
}
