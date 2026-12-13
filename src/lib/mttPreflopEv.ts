import { handOf, type Card } from './cards'
import { mttRangeForSeat } from './mttPostflopRange'
import type { MttDecision, MttHandSetup, MttHandState, MttRangeSets } from './mttHandSim'
import type { Action } from './range'

export interface PreflopEquityTable {
  license: string
  credit: string
  data: { schema: string; classes: string[]; matrix: number[][][]; boardsPerAssignment: number }
}

export interface MttTerminalEv {
  source: 'terminal-all-in-equity'
  unit: 'bb'
  convention: 'incremental-from-decision'
  actions: Action[]
  frequencies: number[]
  action_evs: number[]
  best_ev: number
  action_ev_losses: number[]
  pot: number
  call_cost: number
  uncalled_return: number
  showdown_pot: number
  equity: number
  rounding_error_bound_bb: number
  node_key: string
  range_type: 'gto' | 'pto'
  includesICM: false
  includesFoldedCardBunching: false
}

// Batch-only cache for immutable charts. Apply hero blockers after every lookup.
export class TerminalRangeCache {
  private last?: { key: string; ranges: MttRangeSets; value: ReturnType<typeof mttRangeForSeat> }

  resolve(records: MttHandState['actionHistory'], setup: MttHandSetup, ranges: MttRangeSets) {
    const key = JSON.stringify([setup.players, setup.rangeType, records])
    if (this.last?.ranges === ranges && this.last.key === key) return this.last.value
    const value = mttRangeForSeat(records, setup, ranges, [])
    this.last = { key, ranges, value }
    return value
  }
}

let pendingTable: Promise<PreflopEquityTable> | undefined
export function loadPreflopEquityTable(): Promise<PreflopEquityTable> {
  if (!pendingTable) {
    pendingTable = fetch('/equity/georgelipoker-preflop-equity.json').then(async (response) => {
      if (!response.ok) throw new Error('Preflop equity table unavailable')
      const table = await response.json() as PreflopEquityTable
      if (table.data?.schema !== 'georgelipoker/equity-matrix/1' || table.data.classes.length !== 169 || table.data.boardsPerAssignment !== 1712304) throw new Error('Invalid preflop equity table')
      return table
    }).catch((error) => { pendingTable = undefined; throw error })
  }
  return pendingTable
}

/** Exact terminal call/fold chip EV against chart-conditioned, suit-symmetric ranges.
 * No opponent hole cards, future board, or sampled showdown result are used.
 * Nonterminal and multiway decisions require a continuation solver and are refused.
 */
export function terminalMttPreflopEv(
  hand: MttHandState, setup: MttHandSetup, ranges: MttRangeSets,
  decision: Pick<MttDecision, 'weights'>, table: PreflopEquityTable,
  cache?: TerminalRangeCache,
): MttTerminalEv | null {
  if (hand.ended || hand.toAct === null || table.data?.schema !== 'georgelipoker/equity-matrix/1') return null
  const hero = hand.seats[hand.toAct]
  const opponents = hand.seats.filter((seat) => !seat.folded && seat.position !== hand.hero)
  if (!hero || hero.position !== hand.hero || hero.folded || hero.allIn || opponents.length !== 1 || !opponents[0].allIn) return null
  const villain = opponents[0]
  const cost = Math.min(hero.remainingStack, villain.streetCommitted - hero.streetCommitted)
  if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(hand.pot) || hand.pot <= 0) return null
  // Raising cannot create action against an all-in player. Refuse a mismatched chart.
  const { call, fold, raise } = decision.weights
  if ([call, fold, raise].some((p) => !Number.isFinite(p) || p < 0 || p > 1) || raise > 1e-9 || Math.abs(call + fold - 1) > 1e-6) return null
  const records = hand.actionHistory.filter((record) => record.position === villain.position)
  const range = cache ? cache.resolve(records, setup, ranges) : mttRangeForSeat(records, setup, ranges, [])
  if (!range) return null
  const blocked = new Set(hero.cards.map((card) => card.rank + card.suit))
  const masses = new Map<string, number>()
  for (const combo of range) {
    if (combo.cards.some((card) => blocked.has(card))) continue
    const cards = combo.cards.map((card) => ({ rank: card[0], suit: card[1] } as Card)) as [Card, Card]
    const label = handOf(cards).label.toLowerCase()
    masses.set(label, (masses.get(label) ?? 0) + combo.weight)
  }
  const heroIndex = table.data.classes.indexOf(handOf(hero.cards).label.toLowerCase())
  if (heroIndex < 0) return null
  let total = 0
  let share = 0
  for (const [label, mass] of masses) {
    const index = table.data.classes.indexOf(label)
    const cell = table.data.matrix[heroIndex]?.[index]
    if (!cell || cell.length !== 3 || cell.some((x) => !Number.isFinite(x) || x < 0 || x > 1) || Math.abs(cell.reduce((a, b) => a + b, 0) - 1) > 1e-6) return null
    total += mass
    share += mass * (cell[0] + cell[1] / 2)
  }
  if (total <= 0) return null
  const equity = share / total
  // The BB ante is already in the pot but is not part of streetCommitted.
  const uncalled = Math.max(0, villain.streetCommitted - hero.streetCommitted - cost)
  const showdownPot = hand.pot + cost - uncalled
  if (showdownPot <= 0) return null
  const evs = [equity * showdownPot - cost, 0]
  const best = Math.max(...evs)
  return {
    source: 'terminal-all-in-equity', unit: 'bb', convention: 'incremental-from-decision',
    actions: ['call', 'fold'], frequencies: [call, fold], action_evs: evs,
    best_ev: best, action_ev_losses: evs.map((ev) => Math.max(0, best - ev)),
    pot: hand.pot, call_cost: cost, uncalled_return: uncalled, showdown_pot: showdownPot,
    equity, rounding_error_bound_bb: showdownPot * 0.000015,
    node_key: JSON.stringify({ version: 1, source: 'georgelipoker-equity-2026-11-06',
      rangeType: setup.rangeType, players: setup.players, hero: hand.hero, cards: [...blocked].sort(), pot: hand.pot,
      seats: hand.seats.map((s) => [s.position, s.remainingStack, s.streetCommitted, s.committed, s.folded, s.allIn]),
      history: hand.actionHistory.map((a) => [a.position, a.scenario, a.villain, a.action, a.amount, a.effective_stack]),
      range: [...masses].sort(), frequencies: [call, fold] }),
    range_type: setup.rangeType, includesICM: false, includesFoldedCardBunching: false,
  }
}
