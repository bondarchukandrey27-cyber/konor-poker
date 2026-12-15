export type BettingStreet = 'preflop' | 'flop' | 'turn' | 'river'

export interface BettingSeat {
  id: string
  stack: number
  committed: number
  /** Non-refundable ante chips included in committed and in the main pot. */
  deadCommitted?: number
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

export interface SidePot {
  amount: number
  eligible: string[]
  cap: number
}

export interface SidePotPayout {
  pot: SidePot
  winners: string[]
  shares: Record<string, number>
}

export interface BettingStateValidation {
  ok: boolean
  errors: string[]
}

/** Read-only ledger guard used by simulations and diagnostics. It deliberately
 * does not reject legal fractional BB values; it only reports impossible
 * state transitions without changing the live engine. */
export function validateBettingState(state: BettingState, tolerance = 1e-7): BettingStateValidation {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const seat of state.seats) {
    if (!seat.id || ids.has(seat.id)) errors.push(`duplicate seat id: ${seat.id}`)
    ids.add(seat.id)
    for (const [name, value] of [['stack', seat.stack], ['committed', seat.committed], ['streetCommitted', seat.streetCommitted]] as const) {
      if (!Number.isFinite(value) || value < -tolerance) errors.push(`${seat.id} has invalid ${name}`)
    }
    if (seat.streetCommitted - seat.committed > tolerance) errors.push(`${seat.id} street contribution exceeds total contribution`)
  }
  if (!Number.isFinite(state.pot) || state.pot < -tolerance) errors.push('pot is invalid')
  const committed = state.seats.reduce((sum, seat) => sum + seat.committed, 0)
  if (Math.abs(committed - state.pot) > tolerance) errors.push('pot does not equal committed contributions')
  if (!Number.isFinite(state.lastFullRaise) || state.lastFullRaise <= 0) errors.push('last full raise is invalid')
  return { ok: errors.length === 0, errors }
}

import { determineMultiwayWinners } from './holdemEvaluator'

/** Split total committed chips into the main pot and side pots. Folded seats
 * contribute to the amount but are never eligible to win it. */
export function buildSidePots(state: Pick<BettingState, 'seats'>): SidePot[] {
  const wagered = (seat: BettingSeat) => seat.committed - (seat.deadCommitted ?? 0)
  const levels = [...new Set(state.seats.map(wagered).filter((amount) => amount > 0))].sort((a, b) => a - b)
  const pots: SidePot[] = []
  let previous = 0
  for (const cap of levels) {
    const amount = state.seats.reduce((sum, seat) => sum + Math.max(0, Math.min(wagered(seat), cap) - previous), 0)
    const eligible = state.seats.filter((seat) => !seat.folded && wagered(seat) >= cap).map((seat) => seat.id)
    if (amount > 0) pots.push({ amount, eligible, cap })
    previous = cap
  }
  const dead = state.seats.reduce((sum, seat) => sum + (seat.deadCommitted ?? 0), 0)
  if (dead > 0) {
    const active = state.seats.filter(seat => !seat.folded).map(seat => seat.id)
    if (pots[0]?.eligible.length === active.length) pots[0].amount += dead
    else pots.unshift({ cap: 0, amount: dead, eligible: active })
  }
  return pots
}

/** Allocate each pot among the tied winners supplied by the showdown layer.
 * The betting ledger never guesses hand strength; callers must provide only
 * eligible winners returned by an independent evaluator. BB-denominated
 * fractional shares are retained so the ledger remains exactly conserved. */
export function settleSidePots(
  pots: readonly SidePot[],
  winnersByPot: readonly (readonly string[])[],
): { payouts: Record<string, number>; pots: SidePotPayout[] } {
  const payouts: Record<string, number> = {}
  const settled: SidePotPayout[] = []
  pots.forEach((pot, index) => {
    const winners = [...new Set((winnersByPot[index] ?? []).filter((id) => pot.eligible.includes(id)))]
    if (!winners.length) return
    const share = pot.amount / winners.length
    const shares: Record<string, number> = {}
    winners.forEach((id) => { shares[id] = share; payouts[id] = (payouts[id] ?? 0) + share })
    settled.push({ pot, winners, shares })
  })
  return { payouts, pots: settled }
}

/** Evaluate and settle pots from actual showdown cards. Missing/invalid cards
 * leave that pot unresolved instead of assigning a fabricated payout. */
export function settleSidePotsAtShowdown(
  pots: readonly SidePot[],
  cardsBySeat: Readonly<Record<string, readonly string[]>>,
  board: readonly string[],
): { payouts: Record<string, number>; pots: SidePotPayout[] } {
  const winnersByPot = pots.map((pot) => {
    const eligible = pot.eligible.filter((id) => cardsBySeat[id]?.length === 2)
    const winners = determineMultiwayWinners(eligible.map((id) => cardsBySeat[id]), board)
    return winners?.map((index) => eligible[index]) ?? []
  })
  return settleSidePots(pots, winnersByPot)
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

/** A street closes only after every player who can still act has responded to the live wager. */
export function isBettingRoundComplete(state: BettingState): boolean {
  const wager = liveBet(state)
  return state.seats.every((seat) => seat.folded || seat.allIn ||
    (state.acted.includes(seat.id) && seat.streetCommitted >= wager - 1e-9))
}

export function nextBettingActor(state: BettingState, afterSeatId: string): string | null {
  if (isBettingRoundComplete(state)) return null
  const start = state.seats.findIndex((seat) => seat.id === afterSeatId)
  for (let offset = 1; offset <= state.seats.length; offset++) {
    const seat = state.seats[(start + offset + state.seats.length) % state.seats.length]
    if (!seat.folded && !seat.allIn && seat.stack > 0 &&
      (!state.acted.includes(seat.id) || seat.streetCommitted < liveBet(state) - 1e-9)) return seat.id
  }
  return null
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
  if (isBettingRoundComplete(state)) return []

  const maxTo = seat.streetCommitted + seat.stack
  const wager = liveBet(state)
  const due = callAmount(state, seatId)
  if (state.acted.includes(seatId) && due <= 0) return []
  const canBeCalled = state.seats.some((other) => other.id !== seatId && !other.folded && !other.allIn && other.stack > 0)
  const actions: PostflopAction[] = []
  if (due > 0) {
    actions.push({ kind: 'fold' }, { kind: 'call', amount: due })
    if (seat.raiseAllowed !== false && canBeCalled) {
      const minRaiseTo = wager + Math.max(state.lastFullRaise, 1)
      const potRaiseTo = wager + Math.max(1, state.pot + due, state.lastFullRaise)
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
    if (!canBeCalled || seat.raiseAllowed === false) return actions
    const sizes = [roundedSize(Math.max(1, state.pot * 0.33)), roundedSize(Math.max(1, state.pot * 0.66))]
    for (const amount of [...new Set(sizes)]) {
      const amountTo = seat.streetCommitted + amount
      if (amountTo < maxTo && amount >= state.lastFullRaise) {
        const blindOption = state.street === 'preflop' && wager > 0
        actions.push({ kind: blindOption ? 'raise' : 'bet', amountTo, amount, fullRaise: true })
      }
    }
    if (maxTo > seat.streetCommitted) {
      actions.push({ kind: 'allin', amountTo: maxTo, amount: seat.stack, fullRaise: maxTo - wager >= Math.max(state.lastFullRaise, 1) })
    }
  }
  return actions
}

/** Match the complete action contract, not only its label and target.
 * A stale or forged amount/fullRaise must never alter the ledger or price
 * a different branch. Undefined fields are valid only on unsized actions. */
export function sameBettingAction(
  expected: { kind: string; amount?: number; amountTo?: number; fullRaise?: boolean },
  actual: { kind: string; amount?: number; amountTo?: number; fullRaise?: boolean },
): boolean {
  const sameNumber = (a: number | undefined, b: number | undefined) =>
    a === undefined && b === undefined ||
    Number.isFinite(a) && Number.isFinite(b) && Math.abs(a! - b!) < 1e-9
  return expected.kind === actual.kind &&
    sameNumber(expected.amount, actual.amount) &&
    sameNumber(expected.amountTo, actual.amountTo) &&
    expected.fullRaise === actual.fullRaise
}

export function applyBettingAction(
  state: BettingState,
  seatId: string,
  action: PostflopAction,
): BettingState {
  const listed = legalPostflopActions(state, seatId).some((candidate) => sameBettingAction(candidate, action))
  const actorBefore = state.seats.find((seat) => seat.id === seatId)
  const wagerBefore = liveBet(state)
  const customSize = actorBefore && !actorBefore.folded && !actorBefore.allIn && actorBefore.stack > 0 && !isBettingRoundComplete(state) &&
    (!state.acted.includes(seatId) || callAmount(state, seatId) > 0) &&
    (action.kind === 'bet' || action.kind === 'raise') &&
    actorBefore.raiseAllowed !== false && state.seats.some((other) => other.id !== seatId && !other.folded && !other.allIn && other.stack > 0) && Number.isFinite(action.amountTo) &&
    action.amountTo > wagerBefore && action.amountTo < actorBefore.streetCommitted + actorBefore.stack &&
    action.amountTo >= wagerBefore + Math.max(state.lastFullRaise, 1) - 1e-9 &&
    Math.abs(action.amount - (action.amountTo - actorBefore.streetCommitted)) < 1e-9 && action.fullRaise &&
    (action.kind === 'bet'
      ? wagerBefore === 0 || (state.street !== 'preflop' && wagerBefore === actorBefore.streetCommitted)
      : wagerBefore > actorBefore.streetCommitted || (state.street === 'preflop' && wagerBefore > 0))
  if (!listed && !customSize) throw new Error('Illegal betting action for the current state')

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
  const wagered = (seat: BettingSeat) => seat.committed - (seat.deadCommitted ?? 0)
  const ranked = [...state.seats].sort((a, b) => wagered(b) - wagered(a))
  const highest = ranked[0]
  const runnerUp = ranked[1]
  if (!highest || !runnerUp || highest.folded) return state
  const excess = wagered(highest) - wagered(runnerUp)
  if (excess <= 1e-9) return state
  const seats = state.seats.map((seat) => seat.id === highest.id
    ? { ...seat, committed: seat.committed - excess, streetCommitted: Math.max(0, seat.streetCommitted - excess), stack: seat.stack + excess }
    : { ...seat })
  return { ...state, seats, pot: state.pot - excess }
}
