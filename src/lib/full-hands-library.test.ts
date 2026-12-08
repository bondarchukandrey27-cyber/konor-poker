import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { normalizeMttFullHandBoards, type MttFullHandScript } from './mttFullHands'

type Event =
  | { type: 'deal'; street: string; card: string; board: string[] }
  | { type: 'decision'; street: string; board: string[]; pot: number; stacks: number[]; player: 0 | 1; combo: string; actions: unknown[]; frequencies: number[]; expected: number; selected: number }
  | { type: 'terminal'; result: { kind: string; pot: number } }

describe('production MTT Full Hands library', () => {
  it('has the target mix and only replayable, unique deals with real solver decisions', () => {
    const directory = path.resolve(process.cwd(), 'public', 'mtt-full-hands')
    const index = JSON.parse(readFileSync(path.join(directory, 'index.json'), 'utf8')) as {
      format: string; count: number; hands: { id: string; allInPreflop: boolean }[]
    }
    expect(index.format).toBe('konor-mtt-full-hands')
    expect(index.count).toBe(1100)
    expect(index.hands).toHaveLength(1100)
    expect(new Set(index.hands.map(({ id }) => id)).size).toBe(1100)

    const allIn = index.hands.filter((entry) => entry.allInPreflop)
    const postflop = index.hands.filter((entry) => !entry.allInPreflop)
    expect(allIn).toHaveLength(100)
    expect(postflop).toHaveLength(1000)

    const fullDeals = new Set<string>()
    const streetCoverage = { flop: 0, turn: 0, river: 0 }
    let exactPreflopEv = 0
    for (const entry of index.hands) {
      const sourceHand = JSON.parse(readFileSync(path.join(directory, `${entry.id}.json`), 'utf8')) as MttFullHandScript
      const hand = normalizeMttFullHandBoards(sourceHand) as MttFullHandScript & {
        id: string; hero: string; villain: string; heroCards: string[]; villainCards: string[]; board: string[]
        postflop: { allInPreflop: boolean; result?: unknown; events: Event[]; solver: { iterations: number } | null }
      }
      expect(hand.id).toBe(entry.id)
      expect(hand.postflop.allInPreflop).toBe(entry.allInPreflop)
      exactPreflopEv += hand.preflop.decisions.filter((decision) => decision.ev?.source === 'terminal-all-in-equity').length

      const board = [...hand.board]
      const dealt = [...hand.heroCards, ...hand.villainCards, ...board]
      expect(new Set(dealt).size).toBe(dealt.length)
      for (const card of dealt) expect(card).toMatch(/^[2-9TJQKA][cdhs]$/)

      if (entry.allInPreflop) {
        expect(hand.postflop.result).toBeTruthy()
        expect(hand.postflop.solver).toBeNull()
        expect(hand.postflop.events).toHaveLength(0)
        expect(hand.board).toHaveLength(5)
      } else {
        expect(hand.postflop.solver?.iterations).toBeGreaterThan(0)
        const order = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
        const heroPlayer = order.indexOf(hand.hero) < order.indexOf(hand.villain) ? 0 : 1
        const heroStreets = new Set<string>()
        for (const event of hand.postflop.events) {
          if (event.type === 'deal') {
            expect(event.board).toEqual(board)
            expect(dealt).not.toContain(event.card)
            dealt.push(event.card)
            board.push(event.card)
          } else if (event.type === 'decision') {
            expect(event.board).toEqual(board)
            expect(Number.isFinite(event.pot) && event.pot > 0).toBe(true)
            expect(event.stacks.every((stack) => Number.isFinite(stack) && stack >= 0)).toBe(true)
            expect(event.actions.length).toBe(event.frequencies.length)
            expect(event.expected).toBeGreaterThanOrEqual(0)
            expect(event.expected).toBeLessThan(event.actions.length)
            expect(event.selected).toBeGreaterThanOrEqual(0)
            expect(event.selected).toBeLessThan(event.actions.length)
            expect(event.frequencies.every((frequency) => Number.isFinite(frequency) && frequency >= 0 && frequency <= 1)).toBe(true)
            expect(Math.abs(event.frequencies.reduce((sum, frequency) => sum + frequency, 0) - 1)).toBeLessThan(0.002)
            if (event.player === heroPlayer) heroStreets.add(event.street)
          }
        }
        expect(heroStreets.has('flop')).toBe(true)
        for (const street of ['flop', 'turn', 'river'] as const) {
          if (heroStreets.has(street)) streetCoverage[street]++
        }
      }

      const dealKey = JSON.stringify([hand.hero, hand.villain, [...dealt].sort()])
      expect(fullDeals.has(dealKey)).toBe(false)
      fullDeals.add(dealKey)
    }

    expect(streetCoverage.flop).toBe(1000)
    expect(streetCoverage.turn).toBeGreaterThan(0)
    expect(streetCoverage.river).toBeGreaterThan(0)
    expect(exactPreflopEv).toBe(50)
  }, 30_000)

  it('keeps an explicit index for the exact terminal preflop EV subset', () => {
    const directory = path.resolve(process.cwd(), 'public', 'mtt-full-hands')
    const evIndex = JSON.parse(readFileSync(path.join(directory, 'preflop-ev-index.json'), 'utf8')) as { version: number; source: string; count: number; policy: string; nodes: unknown[] }
    expect(evIndex).toMatchObject({ version: 1, source: 'mtt-full-hands', count: 50, policy: 'exact-terminal-only' })
    expect(evIndex.nodes).toHaveLength(50)
  })
})

describe('solver event board ordering', () => {
  it('keeps turn and river in the order they were dealt when replaying a solver line', () => {
    const hand = {
      version: 1, id: 'mtt-test', format: 'mtt', rangeType: 'gto', stack: 20,
      players: 6, hero: 'BTN', villain: 'BB', heroCards: ['As', 'Kd'], villainCards: ['Qh', 'Jc'],
      board: ['4h', '5s', 'Qs', '2c', '6c'],
      preflop: { decisions: [], completed: {} },
      postflop: { allInPreflop: false, solver: { iterations: 200, exploitability_pct_of_pot: null, payoff_unit: 'chips' }, events: [
        { type: 'deal', street: 'turn', card: '2c', board: ['4h', '5s', 'Qs'] },
        { type: 'decision', street: 'turn', board: ['4h', '5s', 'Qs', '2c'], pot: 10, stacks: [10, 10], player: 0, combo: 'AsKd', actions: [{ kind: 'check', amount_to: null }], frequencies: [1], expected: 0, selected: 0 },
        { type: 'deal', street: 'river', card: '6c', board: ['4h', '5s', 'Qs', '2c'] },
        { type: 'decision', street: 'river', board: ['4h', '5s', 'Qs', '6c', '2c'], pot: 10, stacks: [10, 10], player: 0, combo: 'AsKd', actions: [{ kind: 'check', amount_to: null }], frequencies: [1], expected: 0, selected: 0 },
      ] },
    } as unknown as MttFullHandScript
    const normalized = normalizeMttFullHandBoards(hand)
    expect(normalized.postflop.events[1]).toMatchObject({ board: ['4h', '5s', 'Qs', '2c'] })
    expect(normalized.postflop.events[3]).toMatchObject({ board: ['4h', '5s', 'Qs', '2c', '6c'] })
  })
})
