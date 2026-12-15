import { determineMultiwayWinners } from './holdemEvaluator'
import { buildSidePots, settleSidePots, type SidePot } from './postflopBetting'
import type { WeightedOpponentHand } from './opponentModelEv'

const DECK = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(suit => rank + suit))

export interface MultiwayRangeSeat {
  id: string
  range: readonly WeightedOpponentHand[]
  committed: number
}

export interface MultiwayRangeAllInInput {
  heroId: string
  heroCards: readonly [string, string]
  heroCommittedBefore: number
  opponents: readonly MultiwayRangeSeat[]
  board?: readonly string[]
  maxStates?: number
}

export interface MultiwayRangeAllInEv {
  evBb: number
  averagePayoutBb: number
  investedBb: number
  weightedStates: number
  runouts: number
  source: 'exact-terminal-weighted-range'
  calculation: 'exhaustive-range-runout'
}

function combinations<T>(items: readonly T[], count: number): T[][] {
  const result: T[][] = []
  const current: T[] = []
  const visit = (start: number, left: number) => {
    if (!left) { result.push([...current]); return }
    for (let i = start; i <= items.length - left; i++) { current.push(items[i]); visit(i + 1, left - 1); current.pop() }
  }
  visit(0, count)
  return result
}

function validCard(card: string): boolean { return DECK.includes(card) }

/** Exact all-in EV over a small, weighted multiway range. It enumerates every
 * non-overlapping opponent combo and every legal runout. The caller must pass
 * active opponents only; folded-card bunching is intentionally not inferred. */
export function exactMultiwayRangeAllInEv(input: MultiwayRangeAllInInput): MultiwayRangeAllInEv {
  const board = [...(input.board ?? [])]
  const maxStates = input.maxStates ?? 250000
  if (board.length > 4 || new Set(board).size !== board.length || board.some(card => !validCard(card))) throw Error('Invalid range all-in board')
  if (!Number.isFinite(input.heroCommittedBefore) || input.heroCommittedBefore < 0 || input.opponents.length < 1) throw Error('Invalid range all-in state')
  if (new Set(input.opponents.map(seat => seat.id)).size !== input.opponents.length || input.opponents.some(seat => seat.id === input.heroId)) throw Error('Duplicate range all-in seat')
  const known = new Set([...input.heroCards, ...board])
  if (input.heroCards.length !== 2 || new Set(input.heroCards).size !== 2 || [...known].some(card => !validCard(card))) throw Error('Invalid range all-in hero cards')
  if (input.opponents.some(seat => !seat.id || !Number.isFinite(seat.committed) || seat.committed < 0 || !seat.range.length)) throw Error('Invalid range all-in opponent')
  for (const seat of input.opponents) {
    const rangeKeys = seat.range.map(item => [...item.cards].sort().join(':'))
    if (new Set(rangeKeys).size !== rangeKeys.length) throw Error(`Duplicate combo in range ${seat.id}`)
  }
  const heroCommittedAfter = Math.max(...input.opponents.map(seat => seat.committed), 0)
  if (heroCommittedAfter < input.heroCommittedBefore) throw Error('Hero cannot be uncalled below prior contribution')
  const seats = [{ id: input.heroId, committed: heroCommittedAfter }, ...input.opponents.map(seat => ({ id: seat.id, committed: seat.committed }))]
  const pots: SidePot[] = buildSidePots({ seats: seats.map(seat => ({ ...seat, stack: 0, streetCommitted: seat.committed })) })
  const combos: Array<{ hands: readonly (readonly [string, string])[]; weight: number }> = []
  const visit = (index: number, used: Set<string>, hands: (readonly [string, string])[], weight: number) => {
    if (index === input.opponents.length) { combos.push({ hands: [...hands], weight }); return }
    for (const item of input.opponents[index].range) {
      const cards = item.cards
      if (cards.length !== 2 || cards[0] === cards[1] || !cards.every(validCard) || !Number.isFinite(item.weight) || item.weight <= 0 || cards.some(card => used.has(card))) continue
      hands.push(cards); used.add(cards[0]); used.add(cards[1]); visit(index + 1, used, hands, weight * item.weight); used.delete(cards[0]); used.delete(cards[1]); hands.pop()
    }
  }
  visit(0, new Set(known), [], 1)
  if (!combos.length) throw Error('No non-overlapping range combos')
  let stateCount = 0
  for (const combo of combos) {
    const blocked = new Set([...known, ...combo.hands.flat()])
    stateCount += combinations(DECK.filter(card => !blocked.has(card)), 5 - board.length).length
  }
  if (stateCount > maxStates) throw Error(`Range all-in exceeds exact budget: ${stateCount} states`)
  let totalWeight = 0
  let payout = 0
  let runouts = 0
  for (const combo of combos) {
    const blocked = new Set([...known, ...combo.hands.flat()])
    const boards = combinations(DECK.filter(card => !blocked.has(card)), 5 - board.length)
    const weight = combo.weight
    for (const runout of boards) {
      const players = [input.heroCards, ...combo.hands]
      const winnersByPot = pots.map(pot => {
        const eligible = pot.eligible.map(id => id === input.heroId ? 0 : input.opponents.findIndex(seat => seat.id === id) + 1).filter(index => index >= 0)
        const winners = determineMultiwayWinners(eligible.map(index => players[index]), [...board, ...runout]) ?? []
        return winners.map(index => eligible[index]).map(index => index === 0 ? input.heroId : input.opponents[index - 1].id)
      })
      payout += weight * (settleSidePots(pots, winnersByPot).payouts[input.heroId] ?? 0)
      totalWeight += weight
      runouts++
    }
  }
  if (!(totalWeight > 0)) throw Error('Invalid range all-in mass')
  const averagePayoutBb = payout / totalWeight
  const investedBb = heroCommittedAfter - input.heroCommittedBefore
  return { evBb: averagePayoutBb - investedBb, averagePayoutBb, investedBb, weightedStates: combos.length, runouts, source: 'exact-terminal-weighted-range', calculation: 'exhaustive-range-runout' }
}
