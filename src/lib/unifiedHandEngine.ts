import { DECK, type Rng } from './cards'
import { type Position } from './positions'
import type { OpponentProfile } from './intelligentOpponents'
import type { MttHandState } from './mttHandSim'
import { multiwayLegalActions, playMultiwayPostflopAction, startMultiwayPostflop, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import type { PostflopAction } from './postflopBetting'

/** A single hand envelope shared by the preflop and postflop engines.  The
 * preflop state is retained for audit/history; the postflop state reuses the
 * same cards, seats and committed chips instead of dealing a second hand. */
export interface UnifiedHandState {
  phase: 'preflop' | 'flop' | 'turn' | 'river' | 'complete'
  preflop: MttHandState
  postflop: MultiwayPostflopHand | null
  profiles: Readonly<Record<string, OpponentProfile>>
  chipLedger: number
}

const positionOrder: Position[] = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']

export function completeUnifiedBoard(preflop: MttHandState, rng: Rng, prefix: readonly string[] = []): string[] {
  const used = new Set(preflop.seats.flatMap(seat => seat.cards.map(card => `${card.rank}${card.suit}`)))
  const fullDeck = DECK.map(card => `${card.rank}${card.suit}`)
  if (prefix.length > 5 || new Set(prefix).size !== prefix.length ||
    prefix.some(card => used.has(card) || !fullDeck.includes(card))) throw new Error('Invalid existing board')
  const deck = fullDeck.filter(card => !used.has(card) && !prefix.includes(card))
  const board = [...prefix]
  while (board.length < 5) {
    if (!deck.length) throw new Error('No unseen cards remain for the board')
    const index = Math.min(deck.length - 1, Math.floor(rng() * deck.length))
    board.push(deck.splice(index, 1)[0])
  }
  if (new Set(board).size !== board.length) throw new Error('Duplicate board card')
  return board
}

function firstPostflopActor(state: MttHandState): string {
  const buttonIndex = Math.max(0, positionOrder.indexOf('BTN'))
  const active = new Set(state.seats.filter(seat => !seat.folded && !seat.allIn && seat.remainingStack > 0).map(seat => seat.position))
  for (let offset = 1; offset <= positionOrder.length; offset++) {
    const position = positionOrder[(buttonIndex + offset) % positionOrder.length]
    if (active.has(position)) return position
  }
  return state.seats.find(seat => !seat.folded && !seat.allIn)?.position ?? state.seats[0].position
}

/** Convert a completed preflop ledger into the existing postflop ledger.  No
 * chips or cards are regenerated; folded contributions remain in side pots. */
export function transitionPreflopToPostflop(
  preflop: MttHandState,
  profiles: Readonly<Record<string, OpponentProfile>> = {},
  rng: Rng = Math.random,
  boardPrefix: readonly string[] = [],
): UnifiedHandState {
  if (!preflop.ended || preflop.unsupportedReason ||
    (preflop.endReason !== 'preflop-complete' && preflop.endReason !== 'all-in')) {
    throw new Error('Preflop state is not ready for postflop transition')
  }
  const active = preflop.seats.filter(seat => !seat.folded)
  if (active.length < 2) throw new Error('Cannot transition an uncontested hand')
  const allIn = active.every(seat => seat.allIn)
  // Keep the complete runout in the unified hand envelope.  The betting
  // street controls which cards are visible to decisions; retaining the
  // remaining cards avoids redealing or losing turn/river cards when the
  // existing postflop ledger advances streets.
  const board = completeUnifiedBoard(preflop, rng, boardPrefix)
  const bettingSeats = preflop.seats.map(seat => ({
    id: seat.position,
    stack: seat.remainingStack,
    committed: seat.committed,
    deadCommitted: seat.position === 'BB' ? Math.min(1, Math.max(0, seat.committed - seat.streetCommitted)) : 0,
    streetCommitted: 0,
    folded: seat.folded,
    allIn: seat.allIn,
  }))
  const holeCards = Object.fromEntries(preflop.seats.map(seat => [seat.position, seat.cards.map(card => `${card.rank}${card.suit}`)]))
  const postflop = startMultiwayPostflop({
    seats: bettingSeats,
    street: allIn ? 'river' : 'flop',
    board,
    holeCards,
    firstPlayer: firstPostflopActor(preflop),
  })
  const phase = postflop.terminal ? 'complete' : postflop.betting.street
  const chipLedger = preflop.seats.reduce((sum, seat) => sum + seat.startingStack, 0)
  return { phase, preflop, postflop, profiles, chipLedger }
}

export function unifiedLegalActions(hand: UnifiedHandState): PostflopAction[] {
  return hand.postflop ? multiwayLegalActions(hand.postflop) : []
}

export function playUnifiedPostflopAction(hand: UnifiedHandState, action: PostflopAction): UnifiedHandState {
  if (!hand.postflop) throw new Error('Hand has not transitioned to postflop')
  const next = playMultiwayPostflopAction(hand.postflop, action)
  const phase = next.terminal ? 'complete' : next.betting.street
  const ledger = next.betting.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)
  if (Math.abs(ledger - hand.chipLedger) > 1e-7) throw new Error('Unified chip ledger is not conserved')
  return { ...hand, postflop: next, phase }
}
