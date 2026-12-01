import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { nextTournamentCursor, readTournamentCursor, readTournamentJournal, rememberTournamentNote, selectTournamentHand, tournamentKey, tournamentNoteCopy, tournamentName, tournamentGroupNotes, revealedTournamentNotes, tournamentNoteLabel, tournamentPlayerId, recordTournamentHand, readTournamentProgress, tournamentTotals, type TournamentCatalog, type TournamentNote } from './mttTournaments'

const folder = path.join(process.cwd(), 'public', 'mtt-full-hands')
const catalog = JSON.parse(readFileSync(path.join(process.cwd(), 'public', 'mtt-tournaments', 'catalog.json'), 'utf8')) as TournamentCatalog
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8')) as { hands: { id: string; players: number; hero: string; villain: string }[] }
const indexed = new Map(index.hands.map((hand) => [hand.id, hand]))
const sourceCache = new Map<string, any>()

function evidenceMatches(note: TournamentNote, id: string): boolean {
  let hand = sourceCache.get(id)
  if (!hand) {
    hand = JSON.parse(readFileSync(path.join(folder, id + '.json'), 'utf8'))
    sourceCache.set(id, hand)
  }
  if (note.kind === 'blind_call') return hand.preflop.completed.actionHistory.some((action: { position: string; scenario: string; action: string }) =>
    action.position === note.position && action.scenario === 'vs-raise' && action.action === 'call')
  if (note.kind === 'late_open') return hand.preflop.completed.actionHistory.some((action: { position: string; scenario: string; action: string }) =>
    action.position === note.position && action.scenario === 'open' && action.action === 'raise')
  if (note.kind === 'preflop_open') return hand.preflop.completed.actionHistory.some((action: { position: string; scenario: string; action: string }) =>
    action.position === note.position && action.scenario === 'open' && action.action === 'raise')
  if (note.kind === 'preflop_fold') return hand.preflop.completed.actionHistory.some((action: { position: string; scenario: string; action: string }) =>
    action.position === note.position && action.scenario === 'vs-raise' && action.action === 'fold')
  const order = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
  const heroPlayer = order.indexOf(hand.hero) < order.indexOf(hand.villain) ? 0 : 1
  const target = note.kind.split('_')[1]
  return hand.postflop.events.some((event: { type: string; player: number; street: string; actions: { kind: string }[]; selected: number }) => {
    if (event.type !== 'decision' || event.player === heroPlayer || event.street !== note.stage) return false
    const selected = event.actions[event.selected]?.kind
    return target === 'bet' ? ['bet', 'raise', 'allin'].includes(selected)
      : target === 'check' ? selected === 'check' : selected === 'call'
  })
}

describe('prepared MTT tournaments', () => {
  it('partitions every eligible saved hand exactly once, preserving player and hero filters', () => {
    for (const [key, groups] of Object.entries(catalog.groups)) {
      const [players, seat] = key.split(':')
      const actual = groups.flatMap((group) => group.handIds)
      const expected = index.hands.filter((hand) => hand.players === Number(players) && (seat === 'random' || hand.hero === seat)).map((hand) => hand.id)
      expect(actual, key).toEqual(expected)
      expect(new Set(actual).size, key).toBe(actual.length)
      expect(groups.every((group) => group.handIds.length > 0 && group.handIds.length <= 50)).toBe(true)
    }
  })

  it('retains the 126 original reads and verifies every early scouting observation against saved actions', () => {
    let originalCount = 0
    for (const [key, groups] of Object.entries(catalog.groups)) {
      for (const group of groups) {
        const original = group.notes.filter((note) => !note.preparedScouting)
        originalCount += original.length
        if (group.handIds.length === 50) expect(original.length, key).toBeGreaterThanOrEqual(2)
        expect(original.length, key).toBeLessThanOrEqual(3)
        for (const note of group.notes) {
          expect(group.handIds[note.triggerHand - 1]).toBe(note.handId)
          expect(indexed.get(note.handId)?.villain).toBe(note.position)
          expect(note.hits).toBe(note.evidenceIds.length)
          expect(note.hits).toBeGreaterThanOrEqual(3)
          expect(note.observed).toBeGreaterThanOrEqual(note.hits)
          expect(note.hits / note.observed).toBeGreaterThanOrEqual(0.6)
          expect(new Set(note.evidenceIds).size).toBe(note.evidenceIds.length)
          for (const id of note.evidenceIds) {
            if (!note.preparedScouting) expect(group.handIds.indexOf(id)).toBeLessThan(note.triggerHand - 1)
            else expect(id).not.toBe(note.handId)
            expect(indexed.get(id)?.players).toBe(indexed.get(note.handId)?.players)
            expect(indexed.get(id)?.villain).toBe(note.position)
            expect(evidenceMatches(note, id), `${key}: ${note.id} cites ${id}`).toBe(true)
          }
        }
      }
    }
    expect(originalCount).toBe(126)
  })

  it('has a verified read for each of the first five hands in every tournament', () => {
    for (const [key, groups] of Object.entries(catalog.groups)) {
      for (const group of groups) {
        for (let handNumber = 1; handNumber <= Math.min(5, group.handIds.length); handNumber++) {
          const note = group.notes.find((item) => item.triggerHand === handNumber && item.handId === group.handIds[handNumber - 1])
          expect(note, `${key}: hand ${handNumber}`).toBeDefined()
          expect(note?.preparedScouting).toBe(true)
          expect(note?.stage).toBe('preflop')
        }
      }
    }
  })

  it('moves from hand 50 to the next tournament and wraps only after the saved deck ends', () => {
    const key = tournamentKey(8, 'random')
    expect(selectTournamentHand(catalog, 8, 'random', 49)).toMatchObject({ number: 1, handNumber: 50, handCount: 50 })
    expect(selectTournamentHand(catalog, 8, 'random', 50)).toMatchObject({ number: 2, handNumber: 1 })
    const total = catalog.groups[key].reduce((count, group) => count + group.handIds.length, 0)
    expect(nextTournamentCursor(catalog, key, total - 1)).toBe(0)
    const saved = new Map([['sharky-mtt-tournament-v1:8:random', '50']])
    expect(readTournamentCursor({ getItem: (name) => saved.get(name) ?? null }, key)).toBe(50)
  })

  it('keeps opponent names stable within a tournament and changes them in the next', () => {
    const first = selectTournamentHand(catalog, 8, 'random', 0)!
    const later = selectTournamentHand(catalog, 8, 'random', 49)!
    const next = selectTournamentHand(catalog, 8, 'random', 50)!
    expect(first.names).toEqual(later.names)
    expect(next.names).not.toEqual(first.names)
    expect(tournamentPlayerId(first, 'BB')).toBe(tournamentPlayerId(later, 'BB'))
    expect(tournamentPlayerId(first, 'BB')).not.toBe(tournamentPlayerId(next, 'BB'))
    for (const [key, groups] of Object.entries(catalog.groups)) {
      const [players, seat] = key.split(':')
      let cursor = 0
      for (const group of groups) {
        const roster = selectTournamentHand(catalog, Number(players) as 6 | 8 | 9, seat as 'random' | 'BB', cursor)!
        for (let offset = 0; offset < group.handIds.length; offset++) {
          const hand = selectTournamentHand(catalog, Number(players) as 6 | 8 | 9, seat as 'random' | 'BB', cursor + offset)!
          expect(hand.names).toEqual(roster.names)
          for (const note of group.notes.filter((item) => item.triggerHand === offset + 1)) {
            expect(tournamentPlayerId(hand, note.position)).toBe(tournamentPlayerId(roster, note.position))
            expect(hand.names[note.position]).toBe(roster.names[note.position])
          }
        }
        cursor += group.handIds.length
      }
    }
    const note = catalog.groups['8:random'].flatMap((group) => group.notes)[0]
    expect(tournamentNoteCopy(note, 'Mira', 'en').observation).toContain(`${note.hits}/${note.observed}`)
    expect(tournamentNoteCopy(note, 'Mira', 'ua').advice.length).toBeGreaterThan(20)
  })

  it('keeps shown notes in a deduplicated local journal across tournament changes', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    const first = catalog.groups['8:random'][0].notes[0]
    const selection = selectTournamentHand(catalog, 8, 'random', first.triggerHand - 1)!
    rememberTournamentNote(storage, selection, first)
    rememberTournamentNote(storage, selection, first)
    expect(readTournamentJournal(storage)).toHaveLength(1)
    expect(readTournamentJournal(storage)[0].playerId).toBe(tournamentPlayerId(selection, first.position))
    const second = catalog.groups['8:random'][1].notes[0]
    const nextSelection = selectTournamentHand(catalog, 8, 'random', 50 + second.triggerHand - 1)!
    rememberTournamentNote(storage, nextSelection, second)
    expect(readTournamentJournal(storage).map((entry) => entry.number)).toEqual([2, 1])
  })

  it('names every tournament group and unlocks notes only at the matching moment', () => {
    for (const groups of Object.values(catalog.groups)) {
      for (let number = 1; number <= groups.length; number++) expect(tournamentName(number).length).toBeGreaterThan(5)
    }
    expect(tournamentName(1)).toBe('WSOP Main Event')
    expect(tournamentName(16)).toBe('WSOP Main Event')
    const selection = selectTournamentHand(catalog, 8, 'random', 0)!
    const notes = tournamentGroupNotes(catalog, selection)
    const note = notes[0]
    expect(notes.length).toBeGreaterThan(0)
    expect(revealedTournamentNotes(notes, 1)).toEqual([])
    expect(revealedTournamentNotes(notes, note.triggerHand).some((item) => item.id === note.id)).toBe(false)
    expect(revealedTournamentNotes(notes, note.triggerHand, note.id)).toContainEqual(note)
    expect(revealedTournamentNotes(notes, note.triggerHand + 1)).toContainEqual(note)
    expect(tournamentNoteLabel(note.kind, 'ua').color).toMatch(/^#/)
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
