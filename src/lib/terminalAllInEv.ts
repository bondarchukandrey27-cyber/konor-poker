import { determineMultiwayWinners } from './holdemEvaluator'
import { buildSidePots, settleSidePots, type SidePot } from './postflopBetting'

const DECK = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(suit => rank + suit))

export interface TerminalAllInSeat {
  id: string
  holeCards: readonly [string, string]
  committed: number
  folded?: boolean
}

export interface TerminalAllInInput {
  heroId: string
  heroCommittedBefore: number
  seats: readonly TerminalAllInSeat[]
  board?: readonly string[]
}

export interface TerminalAllInEv {
  evBb: number
  boards: number
  averagePayoutBb: number
  investedBb: number
  source: 'exact-terminal-known-hands'
  calculation: 'exhaustive-runout'
}

function combinations<T>(items: readonly T[], count: number): T[][] {
  const result: T[][] = []
  const current: T[] = []
  const visit = (start: number, left: number) => {
    if (!left) { result.push([...current]); return }
    for (let i = start; i <= items.length - left; i++) {
      current.push(items[i]); visit(i + 1, left - 1); current.pop()
    }
  }
  visit(0, count)
  return result
}

function validCardList(input: TerminalAllInInput): string[] {
  const board = [...(input.board ?? [])]
  if (board.length > 4 || new Set(board).size !== board.length || board.some(card => !DECK.includes(card))) throw Error('Invalid terminal board')
  if (!Number.isFinite(input.heroCommittedBefore) || input.heroCommittedBefore < 0) throw Error('Invalid prior contribution')
  const cards = [...board, ...input.seats.flatMap(seat => [...seat.holeCards])]
  if (new Set(cards).size !== cards.length || cards.some(card => !DECK.includes(card))) throw Error('Duplicate or invalid terminal cards')
  if (input.seats.length < 2 || !input.seats.some(seat => seat.id === input.heroId)) throw Error('Hero seat is missing')
  if (input.seats.some(seat => !Number.isFinite(seat.committed) || seat.committed < 0)) throw Error('Invalid terminal contribution')
  return board
}

/** Exact showdown EV for a fully specified all-in state. This intentionally
 * has no range or policy assumptions: every legal board runout is enumerated,
 * and each main/side pot is settled only among eligible non-folded seats. */
export function exactTerminalAllInEv(input: TerminalAllInInput): TerminalAllInEv {
  const board = validCardList(input)
  const hero = input.seats.find(seat => seat.id === input.heroId)!
  if (hero.folded) throw Error('Hero cannot be folded for terminal EV')
  const invested = hero.committed - input.heroCommittedBefore
  if (invested < -1e-9) throw Error('Hero contribution moved backwards')
  const known = new Set([...board, ...input.seats.flatMap(seat => [...seat.holeCards])])
  const runouts = combinations(DECK.filter(card => !known.has(card)), 5 - board.length)
  if (!runouts.length) throw Error('No legal terminal runouts')
  const pots: SidePot[] = buildSidePots({ seats: input.seats.map(seat => ({ id: seat.id, committed: seat.committed, folded: seat.folded, stack: 0, streetCommitted: seat.committed })) })
  let payout = 0
  for (const river of runouts) {
    const winnersByPot = pots.map(pot => {
      const eligible = pot.eligible.map(id => input.seats.findIndex(seat => seat.id === id)).filter(index => index >= 0)
      const winners = determineMultiwayWinners(eligible.map(index => input.seats[index].holeCards), [...board, ...river]) ?? []
      return winners.map(index => eligible[index]).map(index => input.seats[index].id)
    })
    payout += settleSidePots(pots, winnersByPot).payouts[input.heroId] ?? 0
  }
  const averagePayoutBb = payout / runouts.length
  return { evBb: averagePayoutBb - invested, boards: runouts.length, averagePayoutBb, investedBb: invested, source: 'exact-terminal-known-hands', calculation: 'exhaustive-runout' }
}
