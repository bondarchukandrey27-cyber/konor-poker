import type { EvHistoryFields } from './strategyAssessment'
import type { RangeEntry } from '@/data/types'
import {
  dealTable,
  handOf,
  type HoleCards,
  type Rng,
} from './cards'
import {
  positionsFor,
  POSITION_LABELS,
  type PlayerCount,
  type Position,
} from './positions'
import {
  chooseMttAction,
  mttActionWeights,
  resolveMttRange,
  type MttRangeType,
} from './mttRanges'
import {
  openSize,
  threeBetSize,
  fourBetSize,
  type Stack,
  type Scenario,
} from './scenarios'
import type { Action } from './range'
import { opponentActionWeights, type OpponentProfile } from './intelligentOpponents'

export interface MttStackProfile {
  position: Position
  stack: number
}

export interface MttSeat {
  position: Position
  cards: HoleCards
  hand: string
  startingStack: number
  remainingStack: number
  committed: number
  streetCommitted: number
  folded: boolean
  enteredPot: boolean
  allIn: boolean
  lastAction?: string
  lastDecision?: MttDecision
}

export interface MttDecision {
  scenario: Scenario
  position: Position
  villain?: Position
  effectiveStack: Stack
  entry: RangeEntry
  weights: {
    raise: number
    call: number
    fold: number
  }
  /** False means the action is legal but no verified strategy chart exists. */
  strategyAvailable?: boolean
}

export interface MttHandSetup {
  players: PlayerCount
  rangeType: MttRangeType
  seat?: Position
  /** Optional tournament stack assignment, used by offline hand generation. */
  stacks?: readonly number[]
  opponents?: Partial<Record<Position, OpponentProfile>>
  /**
   * Keep legal multiway branches alive for the interactive table.  The
   * exported chart/EV generators leave this disabled because they only have
   * verified heads-up strategy data.
   */
  allowMultiway?: boolean
}

export interface MttActionRecord extends EvHistoryFields {
  position: Position
  action: Action
  label: string
  amount: number
  stack_before: number
  stack_after: number
  scenario: Scenario
  villain?: Position
  effective_stack: Stack
  weights: {
    raise: number
    call: number
    fold: number
  }
  grade: 'correct' | 'partial' | 'wrong' | null
  strategy_frequency?: number
}

/** Show a recorded Full Hands bot action without sampling a new strategy. */
export function replayRecordedMttBotAction(state: MttHandState, record: MttActionRecord, nextActor?: Position): MttHandState {
  if (state.ended || record.position === state.hero) return state
  const index = state.seats.findIndex((seat) => seat.position === record.position)
  if (index < 0) return state
  const seats = state.seats.map((seat) => ({ ...seat }))
  const seat = seats[index]
  seat.folded = record.action === 'fold'
  seat.enteredPot = !seat.folded
  seat.committed += record.amount
  seat.streetCommitted += record.amount
  seat.remainingStack = Math.max(0, record.stack_after)
  seat.allIn = !seat.folded && seat.remainingStack <= 0
  seat.lastAction = record.label
  return { ...state, seats, pot: state.pot + record.amount,
    actionHistory: [...state.actionHistory, record],
    toAct: nextActor ? seats.findIndex((item) => item.position === nextActor) : null }
}

/** Rewind only the recorded actions before the first Hero decision. Cards and stacks stay identical. */
export function rewindMttHandBeforeRecordedActions(state: MttHandState): MttHandState {
  const seats = state.seats.map((seat) => ({ ...seat }))
  for (const record of state.actionHistory) {
    const seat = seats.find((item) => item.position === record.position)
    if (!seat) continue
    seat.committed -= record.amount
    seat.streetCommitted -= record.amount
    seat.remainingStack = seat.startingStack - seat.committed
    seat.folded = false
    seat.enteredPot = false
    seat.allIn = seat.remainingStack <= 0
    seat.lastAction = undefined
    seat.lastDecision = undefined
  }
  return { ...state, seats, toAct: seats.findIndex((seat) => seat.position === state.actionHistory[0]?.position),
    raises: 0, opener: undefined, aggressor: undefined, responder: undefined, acted: [],
    pot: seats.reduce((sum, seat) => sum + seat.committed, 0), ended: false, validFlop: false, actionHistory: [] }
}

export interface MttHandState {
  seats: MttSeat[]
  hero: Position
  toAct: number | null
  raises: number
  aggressor?: Position
  responder?: Position
  opener?: Position
  acted: Position[]
  pot: number
  ended: boolean
  endReason?: string
  validFlop: boolean
  unsupportedReason?: string
  actionHistory: MttActionRecord[]
}

export type MttRangeSets = Partial<Record<Stack, RangeEntry[]>>

export interface MttGenerationStats {
  attempts: number
  accepted: number
  rejected: number
  rejectionReasons: Record<string, number>
}

const AVAILABLE_STACKS: Stack[] = [5, 10, 20, 40, 100]

export function stackProfile(players: PlayerCount): number[] {
  switch (players) {
    case 2:
      return [25, 25]
    case 6:
      return [100, 100, 40, 40, 20, 20]
    case 8:
      return [100, 100, 40, 40, 40, 40, 20, 20]
    case 9:
      return [100, 100, 40, 40, 40, 40, 40, 20, 20]
  }
}

function randomIndex(length: number, rng: Rng): number {
  if (length <= 0) {
    throw new Error('Cannot select an item from an empty collection.')
  }

  const value = rng()

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('Random generator must return a value in [0, 1).')
  }

  return Math.floor(value * length)
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const result = [...items]

  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, rng)
    ;[result[i], result[j]] = [result[j], result[i]]
  }

  return result
}

export function createMttStackAssignments(
  players: PlayerCount,
  rng: Rng = Math.random,
  stackOverrides?: readonly number[],
): MttStackProfile[] {
  const positions = positionsFor(players)
  if (stackOverrides && (
    stackOverrides.length !== players ||
    stackOverrides.some((stack) => !Number.isFinite(stack) || stack <= 0)
  )) {
    throw new Error(`Expected ${players} positive finite stack values.`)
  }
  const stacks = shuffle(
    stackOverrides ? [...stackOverrides] : stackProfile(players),
    rng,
  )

  return positions.map((position, index) => ({
    position,
    stack: stacks[index],
  }))
}

export function chartStackFor(effectiveStack: number): Stack {
  const eligible = AVAILABLE_STACKS.filter(
    (stack) => stack <= effectiveStack,
  )

  return eligible.length
    ? eligible[eligible.length - 1]
    : 5
}

function getSeat(
  seats: MttSeat[],
  position: Position,
): MttSeat | undefined {
  return seats.find((seat) => seat.position === position)
}

function activeSeats(state: MttHandState): MttSeat[] {
  return state.seats.filter((seat) => !seat.folded)
}

function playersAbleToAct(state: MttHandState): MttSeat[] {
  return state.seats.filter(
    (seat) => !seat.folded && !seat.allIn,
  )
}

/**
 * Checks whether continuing would make the pot multiway.
 * Forced blinds and antes do not count as voluntary entries.
 */
export function isUnsupportedMultiwaySpot(
  state: MttHandState,
  actingPosition: Position,
): boolean {
  const participants = state.seats.filter(
    (seat) => seat.enteredPot && !seat.folded,
  ).length

  const actor = getSeat(state.seats, actingPosition)

  if (!actor || actor.folded) return false

  const participantsIfContinue =
    participants + (actor.enteredPot ? 0 : 1)

  return participantsIfContinue > 2
}

function currentBet(state: MttHandState): number {
  return Math.max(
    0,
    ...state.seats.map((seat) => seat.streetCommitted),
  )
}

/** Chips needed to match the live street wager; dead antes are excluded. */
export function callContribution(targetBet: number, streetContribution: number, availableStack: number): number {
  return Math.min(Math.max(0, targetBet - streetContribution), Math.max(0, availableStack))
}

function updatePot(state: MttHandState): number {
  return state.seats.reduce(
    (total, seat) => total + seat.committed,
    0,
  )
}

function minimumRaiseTarget(state: MttHandState): number {
  const bet = currentBet(state)
  const lastRaise = [...state.actionHistory].reverse().find((item) => item.action === 'raise')
  const increment = lastRaise && Number.isFinite(lastRaise.amount) && lastRaise.amount > 0
    ? lastRaise.amount
    : Math.max(1, bet)
  return Math.max(2, bet + increment)
}

function startingEffectiveStack(
  hero: MttSeat,
  villain: MttSeat,
): number {
  return Math.min(hero.startingStack, villain.startingStack)
}

export function scenarioFor(
  state: MttHandState,
  position: Position,
): { scenario: Scenario; villain?: Position } | null {
  if (state.raises === 0) {
    return { scenario: 'open' }
  }

  if (!state.aggressor) return null

  if (state.raises === 1) {
    return {
      scenario: 'vs-raise',
      villain: state.aggressor,
    }
  }

  if (state.raises === 2) {
    if (position !== state.opener) return null

    return {
      scenario: 'vs-3bet',
      villain: state.aggressor,
    }
  }

  if (state.raises === 3) {
    if (position !== state.responder) return null

    return {
      scenario: 'vs-4bet',
      villain: state.aggressor,
    }
  }

  if (state.raises === 4) {
    if (position !== state.responder) return null

    return {
      scenario: 'vs-5bet',
      villain: state.aggressor,
    }
  }

  return null
}

export function decisionForMtt(
  state: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  position: Position,
): MttDecision | null {
  const hero = getSeat(state.seats, position)
  if (!hero) return null

  const spot = scenarioFor(state, position)
  if (!spot) return null

  let effective: number

  if (spot.scenario === 'open') {
    effective = hero.startingStack
  } else {
    const villain = spot.villain
      ? getSeat(state.seats, spot.villain)
      : undefined

    if (!villain) return null

    effective = startingEffectiveStack(hero, villain)
  }

  const chartStack = chartStackFor(effective)
  const entries = rangeSets[chartStack]

  if (!entries) return null

  const entry = resolveMttRange(entries, {
    stack: chartStack,
    rangeType: setup.rangeType,
    scenario: spot.scenario,
    hero: position,
    villain: spot.villain,
    players: setup.players,
  })

  if (!entry) return null

  let weights

  try {
    weights = mttActionWeights(entry, hero.hand)
  } catch {
    return null
  }

  return {
    scenario: spot.scenario,
    position,
    villain: spot.villain,
    effectiveStack: chartStack,
    entry,
    weights,
  }
}

function unsupportedMultiwayDecision(
  state: MttHandState,
  setup: MttHandSetup,
  position: Position,
): MttDecision {
  const hero = getSeat(state.seats, position)!
  const opponent = state.aggressor ?? activeSeats(state).find((seat) => seat.position !== position)?.position
  const effective = Math.min(
    hero.startingStack,
    ...activeSeats(state).filter((seat) => seat.position !== position).map((seat) => seat.startingStack),
  )
  const scenario: Scenario = state.raises === 0
    ? 'open'
    : state.raises === 1
      ? 'vs-raise'
      : state.raises === 2
        ? 'vs-3bet'
        : state.raises === 3
          ? 'vs-4bet'
          : 'vs-5bet'
  const facingBet = currentBet(state) > hero.streetCommitted + 1e-9
  const exploratoryRaise = state.raises >= 4 ? 0 : (facingBet ? 0.12 : 0.16)
  const exploratoryCall = facingBet ? (exploratoryRaise ? 0.58 : 0.65) : 1 - exploratoryRaise
  const exploratoryFold = facingBet ? (exploratoryRaise ? 0.30 : 0.35) : 0
  return {
    scenario,
    position,
    villain: opponent,
    effectiveStack: chartStackFor(effective),
    entry: {
      id: 'multiway-legal-actions-no-chart',
      scenario,
      rangeTypes: [setup.rangeType],
      hero: [position],
      ...(opponent ? { villain: [opponent] } : {}),
      range: {},
      note: 'Legal action state; no verified multiway strategy chart is available.',
    },
    // This is an exploratory *legal-action* model, not a solver strategy. It
    // keeps multiway branches alive with a small raise branch so the live
    // engine can reach re-raises and all-ins. The decision remains explicitly
    // ungraded because no verified multiway chart/EV is available.
    weights: { raise: exploratoryRaise, call: exploratoryCall, fold: exploratoryFold },
    strategyAvailable: false,
  }
}

function betSize(
  state: MttHandState,
  setup: MttHandSetup,
  decision: MttDecision,
): number | null {
  const villain = decision.villain
    ? getSeat(state.seats, decision.villain)
    : undefined

  const sizingSetup = {
    format: 'mtt' as const,
    stack: decision.effectiveStack,
    rangeType: setup.rangeType,
    openSize: 2.5 as const,
  }

  switch (decision.scenario) {
    case 'open':
      return openSize(sizingSetup, decision.position)

    case 'vs-raise':
      return villain
        ? threeBetSize(
            sizingSetup,
            decision.position,
            villain.position,
          )
        : null

    case 'vs-3bet':
      return villain
        ? fourBetSize(
            sizingSetup,
            decision.position,
            villain.position,
          )
        : null

    case 'vs-4bet':
      return decision.effectiveStack

    case 'vs-5bet':
      return null
  }
}

/** The single chart-defined aggressive target shown to the player. */
export function mttAggressiveTarget(
  state: MttHandState,
  setup: MttHandSetup,
  decision: MttDecision,
): number | null {
  const hero = getSeat(state.seats, state.hero)
  if (!hero) return null
  const maximum = hero.streetCommitted + hero.remainingStack
  const requested = betSize(state, setup, decision) ?? maximum
  const target = Math.min(Math.max(requested, minimumRaiseTarget(state)), maximum)
  return Number.isFinite(target) && target > currentBet(state) + 1e-9 ? target : null
}

function finish(
  state: MttHandState,
  reason: string,
  unsupportedReason?: string,
): MttHandState {
  const active = activeSeats(state)
  const unsupported = Boolean(unsupportedReason)

  return {
    ...state,
    toAct: null,
    ended: true,
    endReason: reason,
    unsupportedReason,
    pot: updatePot(state),
    validFlop:
      !unsupported &&
      active.length === 2 &&
      (reason === 'preflop-complete' || reason === 'all-in'),
  }
}

/**
 * Returns the next player who must act.
 *
 * The search begins at state.toAct and moves clockwise
 * through the original table order.
 *
 * Folded and all-in players are skipped.
 * Players who have already acted are selected again
 * only when they owe chips after a raise.
 */
export function nextMttActorIndex(
  state: MttHandState,
): number {
  const count = state.seats.length

  if (count === 0) return -1

  const start = state.toAct ?? 0
  const bet = currentBet(state)

  for (let offset = 0; offset < count; offset++) {
    const index = (start + offset) % count
    const seat = state.seats[index]

    if (seat.folded || seat.allIn) continue

    const owes = seat.streetCommitted < bet
    const hasActed = state.acted.includes(seat.position)

    if (!hasActed || owes) {
      return index
    }
  }

  return -1
}

function applyAction(
  state: MttHandState,
  setup: MttHandSetup,
  index: number,
  action: Action,
  decision: MttDecision,
  grade: 'correct' | 'partial' | 'wrong' | null = null,
  raiseTarget?: number,
): MttHandState {
  const seats = state.seats.map((seat) => ({ ...seat }))
  const seat = seats[index]

  const next: MttHandState = {
    ...state,
    seats,
    acted: [...state.acted],
    actionHistory: [...state.actionHistory],
  }

  seat.lastDecision = decision

  const bet = currentBet(state)
  const available = seat.remainingStack

  if (action === 'fold') {
    seat.folded = true
    seat.enteredPot = false
    seat.lastAction = 'Fold'
  }

  if (action === 'call') {
    seat.enteredPot = true

    const amount = callContribution(bet, seat.streetCommitted, available)

    seat.committed += amount
    seat.streetCommitted += amount
    seat.remainingStack -= amount
    seat.allIn = seat.remainingStack <= 0

    seat.lastAction = seat.allIn
      ? 'Call all-in'
      : 'Call'

    next.acted.push(seat.position)
  }

  if (action === 'raise') {
    seat.enteredPot = true

    const maximumTarget =
      seat.streetCommitted + available

    // A short all-in remains legal when the chart has no named raise size.
    const requested = raiseTarget ?? Math.max(betSize(state, setup, decision) ?? maximumTarget, minimumRaiseTarget(state))

    const target = Math.min(requested, maximumTarget)

    if (target <= bet + 1e-9 || (target + 1e-9 < minimumRaiseTarget(state) && target + 1e-9 < maximumTarget)) {
      return finish(
        next,
        'unsupported-action',
        'The selected raise is below the legal minimum raise.',
      )
    }

    const additional = target - seat.streetCommitted

    seat.committed += additional
    seat.streetCommitted = target
    seat.remainingStack -= additional
    seat.allIn = seat.remainingStack <= 0

    seat.lastAction = seat.allIn
      ? `All-in ${target}bb`
      : `Raise ${target}bb`

    next.responder = state.aggressor
    next.aggressor = seat.position

    if (state.raises === 0) {
      next.opener = seat.position
    }

    next.raises += 1

    // After a raise, every other active player must
    // respond to the new bet.
    next.acted = [seat.position]
  }

  next.pot = updatePot(next)

  next.actionHistory.push({
    position: seat.position,
    action,
    label: seat.lastAction ?? action,
    amount: seat.committed - state.seats[index].committed,
    stack_before: state.seats[index].remainingStack,
    stack_after: seat.remainingStack,
    scenario: decision.scenario,
    villain: decision.villain,
    effective_stack: decision.effectiveStack,
    weights: { ...decision.weights },
    grade,
    strategy_frequency: decision.strategyAvailable === false ? undefined : decision.weights[action],
  })

  return next
}

export function playMttBotAction(
  state: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  rng: Rng = Math.random,
): MttHandState {
  if (state.ended) return state

  const active = activeSeats(state)
  const able = playersAbleToAct(state)

  if (active.length <= 1) return finish(state, 'uncontested')
  if (able.length === 0) return finish(state, 'all-in')

  const bet = currentBet(state)
  const needsAction = able.some(
    (seat) =>
      !state.acted.includes(seat.position) ||
      seat.streetCommitted < bet,
  )

  if (!needsAction) return finish(state, 'preflop-complete')

  const selectedIndex = nextMttActorIndex(state)
  if (selectedIndex < 0) return finish(state, 'preflop-complete')

  const seat = state.seats[selectedIndex]

  if (
    state.raises === 0 &&
    seat.position === 'BB' &&
    state.acted.length === 0
  ) {
    return finish(state, 'walk')
  }

  // Interactive mode must hand a multiway spot to Hero before the
  // unsupported-chart guard. The legal-action fallback can then continue the
  // hand without pretending that a verified multiway strategy exists.
  if (seat.position === state.hero) {
    return { ...state, toAct: selectedIndex, pot: updatePot(state) }
  }

  if (isUnsupportedMultiwaySpot(state, seat.position) && !setup.allowMultiway) {
    return finish(
      state,
      'unsupported-range',
      `Multiway pot is unsupported: ${seat.position} would be the third active participant.`,
    )
  }

  const decision = isUnsupportedMultiwaySpot(state, seat.position)
    ? unsupportedMultiwayDecision(state, setup, seat.position)
    : decisionForMtt(state, setup, rangeSets, seat.position)
      ?? (setup.allowMultiway ? unsupportedMultiwayDecision(state, setup, seat.position) : null)

  if (!decision) {
    return finish(
      state,
      'unsupported-range',
      `No supported range for ${seat.position} after ${state.raises} raises.`,
    )
  }

  let action: Action

  try {
    const profile = setup.opponents?.[seat.position]
    action = chooseMttAction(profile ? opponentActionWeights(profile, decision.weights, { scenario: decision.scenario, position: seat.position, stack: decision.effectiveStack }) : decision.weights, rng)
  } catch (error) {
    return finish(
      state,
      'invalid-random',
      error instanceof Error ? error.message : 'Invalid RNG.',
    )
  }

  if (setup.allowMultiway && action === 'raise' && seat.streetCommitted + seat.remainingStack <= bet + 1e-9) action = 'call'
  const next = applyAction(
    state,
    setup,
    selectedIndex,
    action,
    decision,
  )

  if (next.ended) return next

  next.toAct = (selectedIndex + 1) % next.seats.length

  return next
}

function advanceMttHand(
  initial: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  rng: Rng,
  stopAtHero = false,
): MttHandState {
  let state = initial
  const count = state.seats.length

  for (let step = 0; step < 200; step++) {
    const active = activeSeats(state)
    const able = playersAbleToAct(state)

    if (active.length <= 1) {
      return finish(state, 'uncontested')
    }

    if (able.length === 0) {
      return finish(state, 'all-in')
    }

    const bet = currentBet(state)

    const needsAction = able.some(
      (seat) =>
        !state.acted.includes(seat.position) ||
        seat.streetCommitted < bet,
    )

    if (!needsAction) {
      return finish(state, 'preflop-complete')
    }

    const selectedIndex = nextMttActorIndex(state)

    if (selectedIndex < 0) {
      return finish(state, 'preflop-complete')
    }

    const seat = state.seats[selectedIndex]

    // Open charts contain no limp action.
    // If action reaches the BB without a raise,
    // the BB wins the unopened pot.
    if (
      state.raises === 0 &&
      seat.position === 'BB' &&
      state.acted.length === 0
    ) {
      return finish(state, 'walk')
    }

    if (stopAtHero && seat.position === state.hero) {
      return {
        ...state,
        toAct: selectedIndex,
        pot: updatePot(state),
      }
    }

    if (isUnsupportedMultiwaySpot(state, seat.position) && !stopAtHero && !setup.allowMultiway) {
      return finish(
        state,
        'unsupported-range',
        `Multiway pot is unsupported: ${seat.position} would be the third active participant.`,
      )
    }

    const decision = isUnsupportedMultiwaySpot(state, seat.position)
      ? unsupportedMultiwayDecision(state, setup, seat.position)
      : decisionForMtt(state, setup, rangeSets, seat.position)
        ?? (setup.allowMultiway ? unsupportedMultiwayDecision(state, setup, seat.position) : null)

    if (!decision) {
      return finish(
        state,
        'unsupported-range',
        `No supported range for ${seat.position} after ${state.raises} raises.`,
      )
    }

    let action: Action

    try {
      const profile = setup.opponents?.[seat.position]
      action = chooseMttAction(profile ? opponentActionWeights(profile, decision.weights, { scenario: decision.scenario, position: seat.position, stack: decision.effectiveStack }) : decision.weights, rng)
    } catch (error) {
      return finish(
        state,
        'invalid-random',
        error instanceof Error ? error.message : 'Invalid RNG.',
      )
    }

    if (setup.allowMultiway && action === 'raise' && seat.streetCommitted + seat.remainingStack <= bet + 1e-9) action = 'call'
    state = applyAction(
      state,
      setup,
      selectedIndex,
      action,
      decision,
    )

    if (state.ended) return state

    // The next search starts with the player clockwise
    // from the player who just acted.
    state.toAct = (selectedIndex + 1) % count

  }

  return finish(
    state,
    'simulation-limit',
    'Preflop simulation exceeded the action limit.',
  )
}

export function startMttHand(
  setup: MttHandSetup,
  rng: Rng = Math.random,
  rangeSets: MttRangeSets = {},
  stopAtHero = false,
): MttHandState {
  const assignments = createMttStackAssignments(
    setup.players,
    rng,
    setup.stacks,
  )

  const cards = dealTable(setup.players, rng)

  const hero =
    setup.seat ??
    assignments[randomIndex(assignments.length, rng)].position

  const seats: MttSeat[] = assignments.map(
    (assignment, index) => {
      const isSb = assignment.position === 'SB' || (setup.players === 2 && assignment.position === 'BTN')
      const isBb = assignment.position === 'BB'

      const blind = isSb ? 0.5 : isBb ? 1 : 0
      const ante = isBb ? 1 : 0

      const committed = Math.min(
        assignment.stack,
        blind + ante,
      )

      const streetCommitted = Math.min(
        assignment.stack,
        blind,
      )

      return {
        position: assignment.position,
        cards: cards[index],
        hand: handOf(cards[index]).label,
        startingStack: assignment.stack,
        remainingStack: assignment.stack - committed,
        committed,
        streetCommitted,
        folded: false,
        enteredPot: false,
        allIn: assignment.stack - committed <= 0,
      }
    },
  )

  const state: MttHandState = {
    seats,
    hero,
    // positionsFor() returns seats in preflop action order:
    // first position after the BB, ending with the BB.
    toAct: 0,
    raises: 0,
    acted: [],
    pot: 0,
    ended: false,
    validFlop: false,
    actionHistory: [],
  }

  state.pot = updatePot(state)

  return advanceMttHand(
    state,
    setup,
    rangeSets,
    rng,
    stopAtHero,
  )
}

export function generateMttHand(
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  rng: Rng = Math.random,
  maxAttempts = 1000,
): {
  hand: MttHandState
  stats: MttGenerationStats
} {
  const stats: MttGenerationStats = {
    attempts: 0,
    accepted: 0,
    rejected: 0,
    rejectionReasons: {},
  }

  for (let i = 0; i < maxAttempts; i++) {
    stats.attempts++

    const hand = startMttHand(setup, rng, rangeSets)

    if (hand.validFlop) {
      stats.accepted++
      return { hand, stats }
    }

    stats.rejected++

    const reason =
      hand.unsupportedReason ??
      hand.endReason ??
      'unknown'

    stats.rejectionReasons[reason] =
      (stats.rejectionReasons[reason] ?? 0) + 1
  }

  throw new Error(
    `Could not generate a heads-up flop after ${maxAttempts} attempts.`,
  )
}

export function heroMttSeat(
  state: MttHandState,
): MttSeat {
  const seat = getSeat(state.seats, state.hero)

  if (!seat) {
    throw new Error('Hero seat was not found.')
  }

  return seat
}

export function mttTableSummary(
  state: MttHandState,
): string {
  return state.seats
    .map((seat) => {
      const status = seat.folded
        ? 'Folded'
        : seat.allIn
          ? 'All-in'
          : 'Active'

      return `${POSITION_LABELS[seat.position]}: ${seat.startingStack} BB (${status})`
    })
    .join('\n')
}


// ------------------------------------------------------------------
// Interactive MTT trainer

export function startInteractiveMttHand(
  setup: MttHandSetup,
  rng: Rng = Math.random,
  rangeSets: MttRangeSets = {},
): MttHandState {
  return startMttHand(setup, rng, rangeSets, true)
}

export function getMttHeroDecision(
  state: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
): MttDecision | null {
  if (state.ended || state.toAct === null) return null

  const seat = state.seats[state.toAct]

  if (!seat || seat.position !== state.hero) return null
  if (isUnsupportedMultiwaySpot(state, seat.position)) {
    return unsupportedMultiwayDecision(state, setup, seat.position)
  }

  // A legal live node can exist even when the exported chart has no matching
  // entry (for example a deep re-raise sequence). Keep the game playable with
  // the explicitly ungraded exploratory model instead of dead-ending Hero.
  return decisionForMtt(state, setup, rangeSets, state.hero)
    ?? unsupportedMultiwayDecision(state, setup, state.hero)
}

export function applyMttHeroActionStep(
  state: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  action: Action,
  grade: 'correct' | 'partial' | 'wrong' | null = null,
  raiseTarget?: number,
): MttHandState {
  const decision = getMttHeroDecision(state, setup, rangeSets)

  if (!decision || state.toAct === null) {
    throw new Error('It is not Hero’s turn or the MTT spot is unsupported.')
  }

  const heroIndex = state.toAct
  const next = applyAction(state, setup, heroIndex, action, decision, grade, raiseTarget)

  if (action === 'fold' && !next.ended) return finish(next, 'hero-fold')

  if (next.ended) return next

  return {
    ...next,
    toAct: (heroIndex + 1) % next.seats.length,
  }
}
export function playMttHeroAction(
  state: MttHandState,
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  action: Action,
  rng: Rng = Math.random,
): MttHandState {
  const decision = getMttHeroDecision(state, setup, rangeSets)

  if (!decision || state.toAct === null) {
    throw new Error('It is not Hero’s turn or the MTT spot is unsupported.')
  }

  const heroIndex = state.toAct

  let next = applyAction(
    state,
    setup,
    heroIndex,
    action,
    decision,
  )

  if (action === 'fold' && !next.ended) return finish(next, 'hero-fold')

  if (next.ended) return next

  next = {
    ...next,
    toAct: (heroIndex + 1) % next.seats.length,
  }

  return advanceMttHand(
    next,
    setup,
    rangeSets,
    rng,
    true,
  )
}

export function generateInteractiveMttHand(
  setup: MttHandSetup,
  rangeSets: MttRangeSets,
  rng: Rng = Math.random,
  maxAttempts = 1000,
): {
  hand: MttHandState
  stats: MttGenerationStats
} {
  const stats: MttGenerationStats = {
    attempts: 0,
    accepted: 0,
    rejected: 0,
    rejectionReasons: {},
  }

  for (let i = 0; i < maxAttempts; i++) {
    stats.attempts++

    const hand = startInteractiveMttHand(setup, rng, rangeSets)
    const decision = getMttHeroDecision(hand, setup, rangeSets)

    if (decision) {
      stats.accepted++
      return { hand, stats }
    }

    stats.rejected++

    const reason =
      hand.unsupportedReason ??
      hand.endReason ??
      'hero-no-supported-decision'

    stats.rejectionReasons[reason] =
      (stats.rejectionReasons[reason] ?? 0) + 1
  }

  throw new Error(
    `Could not generate an interactive MTT hand after ${maxAttempts} attempts.`,
  )
}
