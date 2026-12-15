import {
  advanceBettingStreet,
  applyBettingAction,
  buildSidePots,
  createBettingState,
  isBettingRoundComplete,
  legalPostflopActions,
  nextBettingActor,
  refundUncalledContribution,
  settleSidePotsAtShowdown,
  type BettingSeat,
  type BettingState,
  type PostflopAction,
  type SidePotPayout,
} from './postflopBetting'

export type MultiwayTerminal = 'uncontested' | 'showdown' | null

export interface MultiwayPostflopHand {
  publicLine?: readonly { actor: string; before: BettingState; action: PostflopAction }[]
  firstPostflopSeat?: string
  betting: BettingState
  board: string[]
  holeCards: Record<string, readonly string[]>
  nextPlayer: string | null
  terminal: MultiwayTerminal
  payouts?: { payouts: Record<string, number>; pots: SidePotPayout[] }
}

export interface MultiwayPostflopInput {
  seats: readonly BettingSeat[]
  street: 'flop' | 'turn' | 'river'
  board: readonly string[]
  holeCards: Readonly<Record<string, readonly string[]>>
  firstPlayer: string
  lastFullRaise?: number
}

function activeSeats(state: BettingState): BettingSeat[] {
  return state.seats.filter((seat) => !seat.folded)
}

/** Move a fully settled pot back into player stacks.  The betting ledger keeps
 * contributions separate while a hand is in progress; once the showdown (or
 * uncontested fold) has a complete payout map, no chips should remain locked
 * in `committed` or `pot` when the caller advances to the next hand. */
function creditPayouts(state: BettingState, payouts: Record<string, number>): BettingState {
  const paid = Object.values(payouts).reduce((sum, amount) => sum + amount, 0)
  const ledger = state.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)
  if (!Number.isFinite(paid) || Math.abs(paid - state.pot) > 1e-7) return state
  const seats = state.seats.map((seat) => ({
    ...seat,
    stack: seat.stack + (payouts[seat.id] ?? 0),
    committed: 0,
    deadCommitted: 0,
    streetCommitted: 0,
    allIn: false,
  }))
  // `ledger` is intentionally computed above as an invariant guard/document
  // for reviewers: payout settlement must conserve the total chip ledger.
  if (Math.abs(seats.reduce((sum, seat) => sum + seat.stack, 0) - ledger) > 1e-7) return state
  return { ...state, seats, pot: 0, acted: [] }
}

function settle(state: BettingState, board: readonly string[], holeCards: Readonly<Record<string, readonly string[]>>): Pick<MultiwayPostflopHand, 'betting' | 'terminal' | 'payouts'> {
  const normalized = refundUncalledContribution(state)
  const active = activeSeats(normalized)
  if (active.length <= 1) {
    const winner = active[0]?.id
    const pots = buildSidePots(normalized)
    const payout = winner
      ? Object.fromEntries([[winner, pots.reduce((sum, pot) => sum + pot.amount, 0)]])
      : {}
    return {
      betting: creditPayouts(normalized, payout),
      terminal: 'uncontested',
      payouts: winner
        ? {
            payouts: payout,
            pots: pots.map((pot) => ({ pot, winners: [winner], shares: { [winner]: pot.amount } })),
          }
        : undefined,
    }
  }
  const pots = buildSidePots(normalized)
  const payouts = settleSidePotsAtShowdown(pots, holeCards, board)
  return { betting: creditPayouts(normalized, payouts.payouts), terminal: 'showdown', payouts }
}

function nextActorAfter(state: BettingState, actor: string): string | null {
  if (isBettingRoundComplete(state)) return null
  return nextBettingActor(state, actor)
}

export function startMultiwayPostflop(input: MultiwayPostflopInput): MultiwayPostflopHand {
  if (input.seats.length < 2) throw new Error('A postflop hand needs at least two seats')
  if (input.board.length < 3 || input.board.length > 5) throw new Error('Postflop board must contain three to five cards')
  if (!input.seats.some((seat) => seat.id === input.firstPlayer)) throw new Error('The first actor is not seated')
  const betting = createBettingState(input.seats.map((seat) => ({ ...seat })), input.street, input.lastFullRaise ?? 1)
  const board = [...input.board]
  const holeCards = { ...input.holeCards }
  // Honour the actual postflop order supplied by the caller (normally the
  // first live seat left of the button), then wrap around the table.  The
  // previous implementation always picked the first array entry, which could
  // silently give action to the wrong player after a preflop all-in/fold.
  const start = betting.seats.findIndex((seat) => seat.id === input.firstPlayer)
  const ordered = start < 0
    ? betting.seats
    : betting.seats.slice(start).concat(betting.seats.slice(0, start))
  const canAct = ordered.filter((seat) => !seat.folded && !seat.allIn && seat.stack > 0)
  const nextPlayer = canAct[0]?.id ?? null
  const loneSeatOwes = canAct.length === 1 && canAct[0].streetCommitted <
    Math.max(...betting.seats.filter(seat => !seat.folded).map(seat => seat.streetCommitted)) - 1e-9
  if (!nextPlayer || activeSeats(betting).length <= 1 || (canAct.length === 1 && !loneSeatOwes && board.length === 5)) {
    const result = settle(betting, board, holeCards)
    return { ...result, board, holeCards, nextPlayer: null }
  }
  return { betting, board, holeCards, nextPlayer, terminal: null, firstPostflopSeat: input.firstPlayer }
}

export function multiwayLegalActions(hand: MultiwayPostflopHand): PostflopAction[] {
  if (hand.terminal || !hand.nextPlayer) return []
  return legalPostflopActions(hand.betting, hand.nextPlayer)
}

export function playMultiwayPostflopAction(hand: MultiwayPostflopHand, action: PostflopAction): MultiwayPostflopHand {
  if (hand.terminal || !hand.nextPlayer) throw new Error('The multiway hand is not waiting for an action')
  const actor = hand.nextPlayer
  let betting = applyBettingAction(hand.betting, actor, action)
  hand = { ...hand, publicLine: [...(hand.publicLine ?? []), { actor, before: hand.betting, action }] }

  if (action.kind === 'fold' && activeSeats(betting).length <= 1) {
    const result = settle(betting, hand.board, hand.holeCards)
    return { ...hand, ...result, nextPlayer: null }
  }

  // An all-in seat does not end the betting round for the remaining players:
  // they still need to call/check or build a side pot.  The round closes only
  // when every live seat has matched the wager (or no live seat remains).
  if (isBettingRoundComplete(betting)) {
    betting = refundUncalledContribution(betting)
    if (betting.street === 'river' || betting.seats.filter(seat => !seat.folded && !seat.allIn).length <= 1) {
      const result = settle(betting, hand.board, hand.holeCards)
      return { ...hand, ...result, nextPlayer: null }
    }
    betting = advanceBettingStreet(betting)
    const first = Math.max(0, betting.seats.findIndex(seat => seat.id === hand.firstPostflopSeat))
    const next = betting.seats.slice(first).concat(betting.seats.slice(0, first))
      .find(seat => !seat.folded && !seat.allIn)?.id ?? null
    return { ...hand, betting, nextPlayer: next, terminal: next ? null : 'showdown' }
  }

  const next = nextActorAfter(betting, actor)
  if (!next) {
    const result = settle(betting, hand.board, hand.holeCards)
    return { ...hand, ...result, nextPlayer: null }
  }
  return { ...hand, betting, nextPlayer: next, terminal: null }
}
