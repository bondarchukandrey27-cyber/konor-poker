export type BettingStreet = 'preflop' | 'flop' | 'turn' | 'river'

export interface BettingSeat {
  id: string
  stack: number
  committed: number
  streetCommitted: number
  folded?: boolean
  allIn?: boolean
  /** False until the next full raise reopens this player's raise option. */
  raiseAllowed?: boolean
}

export interface BettingState {
  street: BettingStreet
  seats: BettingSeat[]
  pot: number
  lastFullRaise: number
  acted: string[]
}

export type PostflopAction =
  | { kind: 'fold' | 'check' }
  | { kind: 'call'; amount: number }
  | { kind: 'bet' | 'raise' | 'allin'; amountTo: number; amount: number; fullRaise: boolean }

const NEXT_STREET: Record<BettingStreet, BettingStreet | null> = {
  preflop: 'flop', flop: 'turn', turn: 'river', river: null,
}

export function createBettingState(
  seats: BettingSeat[],
  street: BettingStreet = 'preflop',
  lastFullRaise = 1,
): BettingState {
  const normalized = seats.map((seat) => ({ ...seat, raiseAllowed: seat.raiseAllowed ?? true }))
  return {
    street,
    seats: normalized,
    pot: normalized.reduce((sum, seat) => sum + seat.committed, 0),
    lastFullRaise: Math.max(0, lastFullRaise),
    acted: [],
  }
}

export function liveBet(state: BettingState): number {
  return Math.max(0, ...state.seats.map((seat) => seat.streetCommitted))
}

export function callAmount(state: BettingState, seatId: string): number {
  const seat = state.seats.find((item) => item.id === seatId)
  if (!seat || seat.folded || seat.allIn) return 0
  return Math.min(
    Math.max(0, liveBet(state) - seat.streetCommitted),
    Math.max(0, seat.stack),
  )
}

function roundedSize(amount: number): number {
  return Math.ceil((amount - 1e-9) * 10) / 10
}

/** Generate legal action choices independently from Solver frequencies. */
export function legalPostflopActions(
  state: BettingState,
  seatId: string,
): PostflopAction[] {
  const seat = state.seats.find((item) => item.id === seatId)
  if (!seat || seat.folded || seat.allIn || seat.stack <= 0) return []

  const maxTo = seat.streetCommitted + seat.stack
  const wager = liveBet(state)
  const due = callAmount(state, seatId)
  const actions: PostflopAction[] = []
  if (due > 0) {
    actions.push({ kind: 'fold' }, { kind: 'call', amount: due })
    if (seat.raiseAllowed !== false) {
      const minRaiseTo = wager + Math.max(state.lastFullRaise, 1)
      const potRaiseTo = wager + Math.max(state.pot + due, state.lastFullRaise)
      const targets = [...new Set([minRaiseTo, roundedSize(potRaiseTo)])]
        .filter((target) => target < maxTo && target > wager)
      for (const amountTo of targets) {
        actions.push({
          kind: 'raise', amountTo, amount: amountTo - seat.streetCommitted,
          fullRaise: amountTo - wager >= state.lastFullRaise,
        })
      }
      if (maxTo > wager) {
        actions.push({ kind: 'allin', amountTo: maxTo, amount: seat.stack, fullRaise: maxTo - wager >= state.lastFullRaise })
      }
    }
  } else {
    actions.push({ kind: 'check' })
    const sizes = [roundedSize(Math.max(1, state.pot * 0.33)), roundedSize(Math.max(1, state.pot * 0.66))]
    for (const amount of [...new Set(sizes)]) {
      const amountTo = seat.streetCommitted + amount
      if (amountTo < maxTo) actions.push({ kind: 'bet', amountTo, amount, fullRaise: true })
    }
    if (maxTo > seat.streetCommitted) {
      actions.push({ kind: 'allin', amountTo: maxTo, amount: seat.stack, fullRaise: maxTo - wager >= Math.max(state.lastFullRaise, 1) })
    }
  }
  return actions
}

export function applyBettingAction(
  state: BettingState,
  seatId: string,
  action: PostflopAction,
): BettingState {
  if (!legalPostflopActions(state, seatId).some((candidate) =>
    candidate.kind === action.kind &&
    ('amountTo' in candidate ? 'amountTo' in action && Math.abs(candidate.amountTo - action.amountTo) < 1e-9 : true),
  )) throw new Error('Illegal betting action for the current state')

  const seats = state.seats.map((seat) => ({ ...seat }))
  const actor = seats.find((seat) => seat.id === seatId)!
  let lastFullRaise = state.lastFullRaise
  if (action.kind === 'fold') { actor.folded = true; actor.raiseAllowed = false }
  if (action.kind === 'call') {
    const amount = callAmount(state, seatId)
    actor.stack -= amount
    actor.committed += amount
    actor.streetCommitted += amount
    actor.allIn = actor.stack <= 1e-9
    actor.raiseAllowed = false
  }
  if (action.kind === 'bet' || action.kind === 'raise' || action.kind === 'allin') {
    const previous = liveBet(state)
    const added = action.amountTo - actor.streetCommitted
    actor.stack -= added
    actor.committed += added
    actor.streetCommitted = action.amountTo
    actor.allIn = actor.stack <= 1e-9
    if (action.fullRaise) lastFullRaise = action.amountTo - previous
    actor.raiseAllowed = false
    if (action.fullRaise) {
      for (const seat of seats) if (seat.id !== seatId && !seat.folded && !seat.allIn) seat.raiseAllowed = true
    }
  }
  return {
    ...state,
    seats,
    pot: seats.reduce((sum, seat) => sum + seat.committed, 0),
    lastFullRaise,
    acted: action.kind === 'bet' || action.kind === 'raise' || action.kind === 'allin'
      ? [seatId]
      : [...state.acted, seatId],
  }
}

/** Close a completed street: only live street contributions reset. */
export function advanceBettingStreet(state: BettingState): BettingState {
  const street = NEXT_STREET[state.street]
  if (!street) throw new Error('The river is the final betting street')
  const seats = state.seats.map((seat) => ({ ...seat, streetCommitted: 0, raiseAllowed: true }))
  return { ...state, street, seats, acted: [], lastFullRaise: 1 }
}

/** Return chips above the second-highest total contribution after betting closes. */
export function refundUncalledContribution(state: BettingState): BettingState {
  const ranked = [...state.seats].sort((a, b) => b.committed - a.committed)
  const highest = ranked[0]
  const runnerUp = ranked[1]
  if (!highest || !runnerUp || highest.folded) return state
  const excess = highest.committed - runnerUp.committed
  if (excess <= 1e-9) return state
  const seats = state.seats.map((seat) => seat.id === highest.id
    ? { ...seat, committed: seat.committed - excess, streetCommitted: Math.max(0, seat.streetCommitted - excess), stack: seat.stack + excess }
    : { ...seat })
  return { ...state, seats, pot: state.pot - excess }
}
