import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { nextTournamentCursor, readTournamentCursor, selectTournamentHand, selectModeTournamentHand, tournamentKey, tournamentName, recordTournamentHand, readTournamentProgress, tournamentTotals, tournamentHandCount, type TournamentCatalog } from './mttTournaments'

const folder = path.join(process.cwd(), 'public', 'mtt-full-hands')
const catalog = JSON.parse(readFileSync(path.join(process.cwd(), 'public', 'mtt-tournaments', 'catalog.json'), 'utf8')) as TournamentCatalog
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8')) as { hands: { id: string; players: number; hero: string; villain: string; allInPreflop: boolean }[] }

describe('prepared MTT tournaments', () => {
  it('partitions every eligible saved hand exactly once, preserving player and hero filters', () => {
    for (const [key, groups] of Object.entries(catalog.groups)) {
      const [players, seat] = key.split(':')
      const actual = groups.flatMap((group) => group.handIds)
      const expected = index.hands.filter((hand) => hand.players === Number(players) && (seat === 'random' || hand.hero === seat)).map((hand) => hand.id)
      expect(actual, key).toEqual(expected)
      expect(new Set(actual).size, key).toBe(actual.length)
      expect(groups.every((group) => group.handIds.length > 0 && group.handIds.length <= 50)).toBe(true)
      expect(groups.every((group) => !('notes' in group))).toBe(true)
    }
  })

  it('moves from hand 50 to the next tournament and stops after the saved deck ends', () => {
    const key = tournamentKey(8, 'random')
    expect(selectTournamentHand(catalog, 8, 'random', 49)).toMatchObject({ number: 1, handNumber: 50, handCount: 50 })
    expect(selectTournamentHand(catalog, 8, 'random', 50)).toMatchObject({ number: 2, handNumber: 1 })
    const total = catalog.groups[key].reduce((count, group) => count + group.handIds.length, 0)
    expect(nextTournamentCursor(catalog, key, total - 1)).toBe(total)
    expect(tournamentHandCount(catalog, key)).toBe(total)
    expect(selectTournamentHand(catalog, 8, 'random', total)).toBeNull()
    const saved = new Map([['sharky-mtt-tournament-v1:8:random', '50']])
    expect(readTournamentCursor({ getItem: (name) => saved.get(name) ?? null }, key)).toBe(50)
  })

  it('keeps ordinary MTT full hands available regardless of weekly objectives', () => {
    const byId = new Map(index.hands.map(hand => [hand.id, hand]))
    for (const players of [6, 8, 9] as const) {
      const key = tournamentKey(players, 'random')
      const count = tournamentHandCount(catalog, key)
      const picked = Array.from({ length: count }, (_, cursor) => selectModeTournamentHand(catalog, players, 'random', cursor, 'career')!)
      expect(new Set(picked.map(hand => hand.handId)).size).toBe(count)
      expect(picked.slice(0, 20).every(hand => byId.get(hand.handId)?.allInPreflop === false)).toBe(true)
      expect(picked.some(hand => byId.get(hand.handId)?.allInPreflop === true)).toBe(true)
      expect(selectModeTournamentHand(catalog, players, 'random', count, 'career')).toBeNull()
      const finalTable = selectTournamentHand(catalog, players, 'random', 0, 'final-table')!
      expect(byId.get(finalTable.handId)?.allInPreflop).toBe(true)
    }
    expect(selectModeTournamentHand(catalog, 6, 'random', 0, 'rush')?.handId).toMatch(/^mtt-(5|10)-/)
  })

  it('uses distinct catalog slices for thematic events instead of only changing the label', () => {
    const base = selectTournamentHand(catalog, 8, 'random', 0)!
    const defense = selectTournamentHand(catalog, 8, 'random', 0, 'bb-defense')!
    const shortStack = selectTournamentHand(catalog, 8, 'random', 0, 'short-stack')!
    expect(defense.handId).not.toBe(base.handId)
    expect(shortStack.handId).not.toBe(defense.handId)
    expect(tournamentHandCount(catalog, tournamentKey(8, 'random'), 'bb-defense')).toBeGreaterThan(0)
  })

  it('uses hand metadata to keep thematic selections focused', () => {
    const defense = selectTournamentHand(catalog, 8, 'random', 0, 'bb-defense')!
    const shortStack = selectTournamentHand(catalog, 8, 'random', 0, 'short-stack')!
    const aggressor = selectTournamentHand(catalog, 8, 'random', 0, 'aggressor')!
    expect(defense.handId).toMatch(/-bb-/)
    expect(shortStack.handId).toMatch(/^mtt-(5|10)-/)
    expect(aggressor.handId).toMatch(/-(btn|sb|bb)-/)
  })

  it('keeps opponent names stable within a tournament and changes them in the next', () => {
    const first = selectTournamentHand(catalog, 8, 'random', 0)!
    const later = selectTournamentHand(catalog, 8, 'random', 49)!
    const next = selectTournamentHand(catalog, 8, 'random', 50)!
    expect(first.names).toEqual(later.names)
    expect(next.names).not.toEqual(first.names)
    for (const [key, groups] of Object.entries(catalog.groups)) {
      const [players, seat] = key.split(':')
      let cursor = 0
      for (const group of groups) {
        const roster = selectTournamentHand(catalog, Number(players) as 6 | 8 | 9, seat as 'random' | 'BB', cursor)!
        for (let offset = 0; offset < group.handIds.length; offset++) {
          const hand = selectTournamentHand(catalog, Number(players) as 6 | 8 | 9, seat as 'random' | 'BB', cursor + offset)!
          expect(hand.names).toEqual(roster.names)
        }
        cursor += group.handIds.length
      }
    }
  })

  it('names every tournament group without opponent observations', () => {
    for (const groups of Object.values(catalog.groups)) {
      for (let number = 1; number <= groups.length; number++) expect(tournamentName(number).length).toBeGreaterThan(5)
    }
    expect(tournamentName(1)).toBe('WSOP Main Event')
    expect(tournamentName(16)).toBe('WSOP Main Event')
    expect(selectTournamentHand(catalog, 8, 'random', 0)).not.toHaveProperty('note')
  })

  it('deduplicates completed hands and keeps the final tournament summary separate', () => {
    const selection = selectTournamentHand(catalog, 8, 'random', 49)!
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    recordTournamentHand(storage, selection, ['correct', 'partial', 'wrong'], 'hero-fold')
    recordTournamentHand(storage, selection, ['wrong'], 'hero-fold')
    expect(tournamentTotals(readTournamentProgress(storage, selection))).toEqual({ played: 1, correct: 1, partial: 1, wrong: 1, folds: 1 })
    const next = selectTournamentHand(catalog, 8, 'random', nextTournamentCursor(catalog, selection.key, selection.cursor))!
    expect(next.number).toBe(2)
    expect(tournamentTotals(readTournamentProgress(storage, next)).played).toBe(0)
  })
})
