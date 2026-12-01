import { advanceBettingStreet, applyBettingAction, createBettingState, legalPostflopActions, liveBet, refundUncalledContribution, type BettingState, type BettingStreet, type PostflopAction } from './postflopBetting'
import { DECK } from './cards'

export interface FallbackPostflopHand {
  betting: BettingState
  heroPlayer: 0 | 1
  board: string[]
  nextPlayer: 0 | 1 | null
  terminal: 'hero-fold' | 'villain-fold' | 'showdown' | null
}

export function startFallbackPostflop(input: {
  street: BettingStreet; pot: number; bets: readonly [number, number]; stacks: readonly [number, number];
  heroPlayer: 0 | 1; board: readonly string[]
}): FallbackPostflopHand {
  const base = Math.max(0, input.pot - input.bets[0] - input.bets[1]) / 2
  const betting = createBettingState([0, 1].map((player) => ({
    id: String(player), stack: input.stacks[player], committed: base + input.bets[player], streetCommitted: input.bets[player],
  })), input.street, Math.max(1, Math.abs(input.bets[0] - input.bets[1])))
  betting.pot = input.pot
  const other = input.heroPlayer === 0 ? 1 : 0
  if (input.bets[other] > input.bets[input.heroPlayer] || (input.bets[0] === input.bets[1] && input.heroPlayer === 1)) betting.acted = [String(other)]
  return { betting, heroPlayer: input.heroPlayer, board: [...input.board], nextPlayer: input.heroPlayer, terminal: null }
}

export function fallbackLegalActions(hand: FallbackPostflopHand, player: 0 | 1): PostflopAction[] {
  return hand.terminal ? [] : legalPostflopActions(hand.betting, String(player))
}

export function fallbackBoard(hand: FallbackPostflopHand): string[] {
  const length = { preflop: 0, flop: 3, turn: 4, river: 5 }[hand.betting.street]
  return hand.board.slice(0, length)
}

export function completeFallbackBoard(board: readonly string[], blocked: readonly string[]): string[] {
  const cards = [...board]
  const used = new Set([...cards, ...blocked].map((card) => card.toLowerCase()))
  for (const card of DECK) {
    if (cards.length === 5) break
    const code = `${card.rank}${card.suit}`
    if (!used.has(code.toLowerCase())) { cards.push(code); used.add(code.toLowerCase()) }
  }
  return cards
}

export function playFallbackPostflop(hand: FallbackPostflopHand, player: 0 | 1, action: PostflopAction): FallbackPostflopHand {
  if (hand.terminal || hand.nextPlayer !== player) throw new Error('This player is not to act')
  let betting = applyBettingAction(hand.betting, String(player), action)
  if (action.kind === 'fold') return { ...hand, betting, nextPlayer: null, terminal: player === hand.heroPlayer ? 'hero-fold' : 'villain-fold' }
  const other = player === 0 ? 1 : 0
  const everyoneActed = betting.acted.includes('0') && betting.acted.includes('1')
  const equalBets = Math.abs(betting.seats[0].streetCommitted - betting.seats[1].streetCommitted) < 1e-9
  const otherAllIn = betting.seats[other].allIn
  if ((everyoneActed && equalBets) || otherAllIn) {
    betting = refundUncalledContribution(betting)
    if (betting.street === 'river' || betting.seats.some((seat) => seat.allIn)) {
      return { ...hand, betting, nextPlayer: null, terminal: 'showdown' }
    }
    betting = advanceBettingStreet(betting)
    const first = betting.seats[0].allIn ? 1 : 0
    return { ...hand, betting, nextPlayer: first as 0 | 1 }
  }
  if (betting.seats[other].allIn) return { ...hand, betting, nextPlayer: null, terminal: 'showdown' }
  return { ...hand, betting, nextPlayer: other as 0 | 1 }
}

export function chooseFallbackBotAction(hand: FallbackPostflopHand): PostflopAction {
  const bot = hand.heroPlayer === 0 ? 1 : 0
  const legal = fallbackLegalActions(hand, bot)
  const due = Math.max(0, liveBet(hand.betting) - hand.betting.seats[bot].streetCommitted)
  if (due > Math.max(hand.betting.pot * 0.75, hand.betting.seats[bot].stack * 0.45)) return legal.find((action) => action.kind === 'fold') ?? legal[0]
  return legal.find((action) => action.kind === 'call' || action.kind === 'check') ?? legal[0]
}
