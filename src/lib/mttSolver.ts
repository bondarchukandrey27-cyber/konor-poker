import { DECK, type Card } from './cards'
import type { MttHandState, MttHandSetup } from './mttHandSim'
import { MTT_SOLVER_SPOT } from './solver'
import {
  getSolverCompatibleCards,
  isSolverCompatible,
  type SolverCompatibleHand,
} from './solverCompatibility'
import type { TrainerSetup } from './trainer'
import type { SuitMap } from './fullHands'

const IDENTITY_SUIT_MAP: SuitMap = {
  c: 'c',
  d: 'd',
  h: 'h',
  s: 's',
}

export interface MttSolverHand extends SolverCompatibleHand {
  heroPosition: 'BTN' | 'BB'
  villainPosition: 'BTN' | 'BB'
}

function asSolverCard(card: Card): string {
  return `${card.rank}${card.suit}`
}

function takeIndex(length: number, rng: () => number): number {
  const value = rng()

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('Random generator must return a value in [0, 1).')
  }

  return Math.floor(value * length)
}

/**
 * Converts a completed MTT preflop hand into the one currently supported
 * postflop solver spot. Returns null for every unsupported scenario.
 */
export function prepareMttSolverHand(
  hand: MttHandState,
  setup: MttHandSetup,
  rng: () => number = Math.random,
): MttSolverHand | null {
  if (!hand.validFlop || !hand.ended) return null
  if (setup.rangeType !== 'gto') return null
  if (setup.players !== 6 && setup.players !== 8 && setup.players !== 9) {
    return null
  }
  if (hand.hero !== 'BTN' && hand.hero !== 'BB') return null

  const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)

  if (active.length !== 2) return null

  const button = active.find((seat) => seat.position === 'BTN')
  const bigBlind = active.find((seat) => seat.position === 'BB')

  if (!button || !bigBlind) return null
  if (
    hand.raises !== 1 ||
    hand.opener !== 'BTN' ||
    hand.aggressor !== 'BTN' ||
    button.startingStack !== MTT_SOLVER_SPOT.startingStack ||
    bigBlind.startingStack !== MTT_SOLVER_SPOT.startingStack
  ) return null
  if (Math.abs(hand.pot - MTT_SOLVER_SPOT.startingPot) > 0.001) return null

  const effectiveStack = Math.min(
    button.remainingStack,
    bigBlind.remainingStack,
  )

  if (Math.abs(effectiveStack - MTT_SOLVER_SPOT.effectiveStack) > 0.001) {
    return null
  }

  const blocked = new Set(
    hand.seats.flatMap((seat) => seat.cards.map(asSolverCard)),
  )
  const flop: string[] = [...MTT_SOLVER_SPOT.board]

  if (flop.some((card) => blocked.has(card))) return null

  const remaining = DECK.filter(
    (card) => !blocked.has(asSolverCard(card)) && !flop.includes(asSolverCard(card)),
  )

  if (remaining.length < 2) return null

  const turnIndex = takeIndex(remaining.length, rng)
  const turn = remaining.splice(turnIndex, 1)[0]
  const river = remaining[takeIndex(remaining.length, rng)]
  const board = [...flop, asSolverCard(turn), asSolverCard(river)]

  const trainerSetup: TrainerSetup = {
    format: 'mtt',
    stack: MTT_SOLVER_SPOT.startingStack,
    rangeType: setup.rangeType,
    openSize: 2,
    players: setup.players,
  }
  const heroSeat = hand.seats.find((seat) => seat.position === hand.hero)!
  const villainPosition = hand.hero === 'BTN' ? 'BB' as const : 'BTN' as const
  const villainSeat = hand.seats.find((seat) => seat.position === villainPosition)!
  const scriptSpot = {
    hero: hand.hero,
    villain: villainPosition,
    heroCards: heroSeat.cards.map(asSolverCard) as [string, string],
    villainCards: villainSeat.cards.map(asSolverCard) as [string, string],
    stack: effectiveStack,
    pot: hand.pot,
    board,
  }

  if (!isSolverCompatible(scriptSpot, trainerSetup)) return null

  const compatibleCards = getSolverCompatibleCards(
    scriptSpot,
    IDENTITY_SUIT_MAP,
    trainerSetup,
    heroSeat.cards,
  )

  if (!compatibleCards) return null

  return {
    ...compatibleCards,
    heroPosition: hand.hero,
    villainPosition,
  }
}

export function solverCardsForPosition(
  hand: MttSolverHand,
  position: 'BTN' | 'BB',
): [string, string] {
  if (position === hand.heroPosition) return hand.heroCards
  return hand.villainCards
}
