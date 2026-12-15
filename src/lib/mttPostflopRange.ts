import type { Card } from './cards'
import { DECK, handOf, type Rng } from './cards'
import type { RangeEntry } from '@/data/types'
import { mttActionWeights, resolveMttRange } from './mttRanges'
import type {
  MttActionRecord,
  MttHandSetup,
  MttHandState,
  MttRangeSets,
} from './mttHandSim'
import type { Position } from './positions'
import type { MttSolverRequest } from './mttSolverClient'
import { opponentActionWeights, type OpponentProfile } from './intelligentOpponents'

export interface MttPostflopCombo {
  cards: [string, string]
  weight: number
}

export interface MttPostflopRanges {
  oop: MttPostflopCombo[]
  ip: MttPostflopCombo[]
}

export interface MttPostflopSpot extends MttPostflopRanges {
  board: string[]
  effectiveStack: number
  startingPot: number
}

function cardCode(card: Card): string {
  return `${card.rank}${card.suit}`
}

function actionProbability(
  entries: RangeEntry[],
  setup: MttHandSetup,
  record: MttActionRecord,
  handLabel: string,
  profile?: OpponentProfile,
): number | null {
  const entry = resolveMttRange(entries, {
    stack: record.effective_stack,
    rangeType: setup.rangeType,
    scenario: record.scenario,
    hero: record.position,
    villain: record.villain,
    players: setup.players,
  })

  if (!entry) return null

  try {
    const weights = mttActionWeights(entry, handLabel)
    return (profile ? opponentActionWeights(profile, weights, {
      scenario: record.scenario, position: record.position, stack: record.effective_stack,
    }) : weights)[record.action]
  } catch {
    return null
  }
}

export function mttRangeForSeat(
  records: MttActionRecord[],
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  board: readonly Card[],
  profile?: OpponentProfile,
): MttPostflopCombo[] | null {
  if (records.length === 0) return null

  const boardCards = new Set(board.map(cardCode))
  const combos: MttPostflopCombo[] = []
  const weightsByClass = new Map<string, number>()

  for (let first = 0; first < DECK.length; first++) {
    const a = DECK[first]
    if (boardCards.has(cardCode(a))) continue

    for (let second = first + 1; second < DECK.length; second++) {
      const b = DECK[second]
      if (boardCards.has(cardCode(b))) continue

      const handLabel = handOf([a, b]).label
      let weight = weightsByClass.get(handLabel)

      if (weight === undefined) {
        weight = 1
        for (const record of records) {
          const entries = rangeSets[record.effective_stack]
          if (!entries) return null
          const probability = actionProbability(entries, setup, record, handLabel, profile)
          if (probability === null) return null
          weight *= probability
          if (weight === 0) break
        }
        weightsByClass.set(handLabel, weight)
      }

      if (weight > 0) {
        combos.push({
          cards: [cardCode(a), cardCode(b)],
          weight,
        })
      }
    }
  }

  return combos.length > 0 ? combos : null
}

/**
 * Reconstructs each live player's combo range by multiplying the MTT chart
 * frequency of every preflop action they actually took. It refuses hands that
 * are not heads-up postflop or whose action history cannot be resolved.
 */
export function buildMttPostflopRanges(
  hand: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  board: readonly Card[],
): MttPostflopRanges | null {
  if (!hand.ended || !hand.validFlop) return null
  if (board.length < 3 || board.length > 5) return null
  if (new Set(board.map(cardCode)).size !== board.length) return null

  const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)
  if (active.length !== 2) return null

  const first = active[0]
  const second = active[1]
  const firstRecords = hand.actionHistory.filter(
    (record) => record.position === first.position,
  )
  const secondRecords = hand.actionHistory.filter(
    (record) => record.position === second.position,
  )
  const firstRange = mttRangeForSeat(
    firstRecords,
    setup,
    rangeSets,
    board,
  )
  const secondRange = mttRangeForSeat(
    secondRecords,
    setup,
    rangeSets,
    board,
  )

  if (!firstRange || !secondRange) return null

  // In MTT postflop, blinds act first and later positions are in position.
  const postflopOrder: Position[] = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
  const firstIndex = postflopOrder.indexOf(first.position)
  const secondIndex = postflopOrder.indexOf(second.position)

  if (firstIndex < 0 || secondIndex < 0 || firstIndex === secondIndex) {
    return null
  }

  return firstIndex < secondIndex
    ? { oop: firstRange, ip: secondRange }
    : { oop: secondRange, ip: firstRange }
}

/** Serializes weighted exact card combinations in solver range notation. */
export function serializeMttPostflopRange(
  combos: readonly MttPostflopCombo[],
): string {
  return combos
    .map(({ cards, weight }) => `${cards[0]}${cards[1]}:${Number(weight.toFixed(8))}`)
    .join(',')
}

/** Builds an exact solver input from a completed heads-up MTT preflop hand. */
export function buildMttPostflopSpot(
  hand: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  board: readonly Card[],
): MttPostflopSpot | null {
  if (board.length !== 3) return null
  const boardCodes = board.map(cardCode)
  if (new Set(boardCodes).size !== 3) return null

  const dealt = new Set(hand.seats.flatMap((seat) => seat.cards.map(cardCode)))
  if (boardCodes.some((card) => dealt.has(card))) return null

  const ranges = buildMttPostflopRanges(hand, setup, rangeSets, board)
  if (!ranges) return null

  const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)
  const effectiveStack = Math.min(...active.map((seat) => seat.remainingStack))
  if (!Number.isFinite(effectiveStack) || effectiveStack <= 0) return null
  if (!Number.isFinite(hand.pot) || hand.pot <= 0) return null

  return { board: boardCodes, effectiveStack, startingPot: hand.pot, ...ranges }
}

/** Creates a solve config using the compact sizing tree from the MTT export. */
export function mttPostflopSolverConfig(spot: MttPostflopSpot): string {
  const board = spot.board.map((card) => `${card[0]}${card[1]}`).join(' ')
  const oopRange = serializeMttPostflopRange(spot.oop)
  const ipRange = serializeMttPostflopRange(spot.ip)

  return [
    `board = "${board}"`,
    `oop_range = "${oopRange}"`,
    `ip_range = "${ipRange}"`,
    `effective_stack = ${spot.effectiveStack}`,
    `starting_pot = ${spot.startingPot}`,
    'allin_threshold = 67.0',
    // Keep the training action set useful independently of the solver's
    // preferred frequency: include multiple bet sizes, raises, and all-ins.
    'raise_cap = 1',
    'max_iterations = 200',
    'target_exploitability = 0.5',
    '',
    '[sizings.oop.flop]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
    '[sizings.ip.flop]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
    '[sizings.oop.turn]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
    '[sizings.ip.turn]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
    '[sizings.oop.river]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
    '[sizings.ip.river]',
    'bet = { percents = [33.0, 66.0], allin = true }',
    'raise = { percents = [50.0], allin = true }',
    '',
  ].join('\n')
}

/** Builds the exact request payload linking a completed MTT preflop hand to Rust. */
export function buildMttSolverRequest(
  hand: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  board: readonly Card[],
  seed?: number,
): MttSolverRequest | null {
  const spot = buildMttPostflopSpot(hand, setup, rangeSets, board)
  if (!spot) return null

  const active = hand.seats.filter((seat) => seat.enteredPot && !seat.folded)
  const postflopOrder: Position[] = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
  const [first, second] = active
  const oopSeat = postflopOrder.indexOf(first.position) < postflopOrder.indexOf(second.position)
    ? first
    : second
  const ipSeat = oopSeat === first ? second : first
  const hero = active.find((seat) => seat.position === hand.hero)
  if (!hero) return null

  const asCodes = (cards: readonly Card[]): [string, string] => [cardCode(cards[0]), cardCode(cards[1])]
  return {
    config_toml: mttPostflopSolverConfig(spot),
    hero_player: hero.position === oopSeat.position ? 0 : 1,
    oop_cards: asCodes(oopSeat.cards),
    ip_cards: asCodes(ipSeat.cards),
    ...(seed === undefined ? {} : { seed }),
  }
}

/** Deals a flop without colliding with any cards already dealt in the MTT hand. */
export function dealMttPostflopFlop(hand: MttHandState, rng: Rng = Math.random): Card[] | null {
  const blocked = new Set(hand.seats.flatMap((seat) => seat.cards.map(cardCode)))
  const deck = DECK.filter((card) => !blocked.has(cardCode(card)))
  if (deck.length < 3) return null

  for (let index = deck.length - 1; index > 0; index--) {
    const value = rng()
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new Error('Random generator must return a value in [0, 1).')
    }
    const swapIndex = Math.floor(value * (index + 1))
    ;[deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]]
  }
  return deck.slice(0, 3)
}
