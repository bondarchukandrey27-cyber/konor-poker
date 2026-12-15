import { DECK, handOf, type HoleCards, type Rng } from './cards'
import { continuationAction } from './continuationEv'
import type { OpponentProfile } from './intelligentOpponents'
import { chooseMttAction } from './mttRanges'
import { mttRangeForSeat, type MttPostflopCombo } from './mttPostflopRange'
import {
  getMttHeroDecision,
  mttAggressiveTarget,
  playMttBotAction,
  playMttHeroAction,
  type MttHandSetup,
  type MttHandState,
  type MttRangeSets,
} from './mttHandSim'
import type { Action } from './range'
import { playUnifiedPostflopAction, transitionPreflopToPostflop, type UnifiedHandState } from './unifiedHandEngine'

export interface PreflopModelAlternative {
  action: Action
  amountTo?: number
  evBb: number
  samples: number
  effectiveSamples: number
  standardErrorBb: number
  errorBoundBb: number
  best: boolean
  gapBb: number
  gapErrorBb: number
  uncertain: boolean
  method: 'model'
  calculation: 'preflop-full-hand-monte-carlo'
  runouts: number
}

export interface PreflopModelResult {
  alternatives: PreflopModelAlternative[]
  source: 'preflop-full-hand-model'
  unit: 'bb'
  convention: 'incremental-from-decision'
  cacheKey: string
}

function seeded(seed: number): Rng {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

type WeightedRange = { combos: MttPostflopCombo[]; cumulative: number[] }

function weightedCards(range: WeightedRange, used: Set<string>, rng: Rng): [string, string] {
  for (let attempt = 0; attempt < 64; attempt++) {
    const target = rng() * range.cumulative.at(-1)!
    let lo = 0
    let hi = range.cumulative.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (range.cumulative[mid] > target) hi = mid
      else lo = mid + 1
    }
    const { cards } = range.combos[lo]
    if (cards.every(card => !used.has(card))) return cards
  }
  const allowed = range.combos.filter(combo => combo.cards.every(card => !used.has(card)))
  let draw = rng() * allowed.reduce((sum, combo) => sum + combo.weight, 0)
  for (const { cards, weight } of allowed) {
    draw -= weight
    if (draw < 0) return cards
  }
  throw new Error('Observed range has no compatible combination')
}

function cloneWithRandomUnknownCards(state: MttHandState, priors: Map<string, WeightedRange>, rng: Rng): MttHandState {
  const hero = state.seats.find(seat => seat.position === state.hero)
  if (!hero) throw new Error('Hero seat is missing')
  const heroCards = hero.cards.map(card => `${card.rank}${card.suit}`)
  const used = new Set(heroCards)
  const seats = state.seats.map(seat => {
    if (seat.position === state.hero) return { ...seat, cards: seat.cards.map(card => ({ ...card })) as HoleCards }
    const range = priors.get(seat.position)
    const deck = range ? [] : DECK.map(card => `${card.rank}${card.suit}`).filter(card => !used.has(card))
    const [first, second] = range ? weightedCards(range, used, rng) : [
      deck.splice(Math.floor(rng() * deck.length), 1)[0],
      deck.splice(Math.floor(rng() * deck.length), 1)[0],
    ]
    if (!first || !second) throw new Error('Insufficient unseen cards')
    used.add(first)
    used.add(second)
    const cards = [{ rank: first[0], suit: first[1] }, { rank: second[0], suit: second[1] }] as HoleCards
    return { ...seat, cards, hand: handOf(cards).label }
  })
  return { ...state, seats, actionHistory: state.actionHistory.map(item => ({ ...item })) }
}

function heroWealth(state: MttHandState | UnifiedHandState): number {
  if ('postflop' in state) {
    const hero = state.postflop?.betting.seats.find(seat => seat.id === state.preflop.hero)
    if (!hero) throw new Error('Hero seat is missing after transition')
    return hero.stack
  }
  const hero = state.seats.find(seat => seat.position === state.hero)
  if (!hero) throw new Error('Hero seat is missing')
  return hero.remainingStack
}

/** A preflop-only outcome has no postflop ledger to credit the pot. */
export function settledPreflopHeroStack(state: MttHandState): number | null {
  if (!state.ended || state.unsupportedReason) return null
  if (state.endReason === 'hero-fold') return heroWealth(state)
  if (state.endReason !== 'uncontested' && state.endReason !== 'walk') return null
  const active = state.seats.filter(seat => !seat.folded)
  if (active.length !== 1 || !Number.isFinite(state.pot) || state.pot < 0) return null
  return heroWealth(state) + (active[0].position === state.hero ? state.pot : 0)
}

function simulateAlternative(
  initial: MttHandState,
  action: Action,
  setup: MttHandSetup,
  ranges: MttRangeSets,
  profiles: Readonly<Record<string, OpponentProfile>>,
  priors: Map<string, WeightedRange>,
  rng: Rng,
): number | null {
  const randomized = cloneWithRandomUnknownCards(initial, priors, rng)
  const before = heroWealth(randomized)
  const configured = { ...setup, opponents: { ...(setup.opponents ?? {}), ...Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, profile])) }, allowMultiway: true }
  let state = playMttHeroAction(randomized, configured, ranges, action, rng)
  for (let step = 0; !state.ended && !state.validFlop; step++) {
    if (step >= 200) throw new Error('Preflop model exceeded action bound')
    if (state.toAct === null) return null
    const actor = state.seats[state.toAct]
    if (actor.position === state.hero) {
      const decision = getMttHeroDecision(state, configured, ranges)
      if (!decision) return null
      const selected = chooseMttAction(decision.weights, rng)
      const legal = selected === 'raise' && mttAggressiveTarget(state, configured, decision) === null ? 'call' : selected
      state = playMttHeroAction(state, configured, ranges, legal, rng)
    } else {
      state = playMttBotAction(state, configured, ranges, rng)
    }
  }
  if (state.unsupportedReason || !state.ended) {
    throw new Error(`Incomplete preflop rollout: ${state.endReason ?? 'unsettled'}`)
  }
  const settledStack = settledPreflopHeroStack(state)
  if (settledStack !== null) return settledStack - before
  if (state.endReason !== 'preflop-complete' && state.endReason !== 'all-in') {
    throw new Error(`Unsettled preflop outcome: ${state.endReason}`)
  }
  let unified = transitionPreflopToPostflop(state, profiles, rng)
  for (let step = 0; !unified.postflop?.terminal; step++) {
    if (step >= 256 || !unified.postflop) throw new Error('Postflop model exceeded action bound')
    const actor = unified.postflop.nextPlayer
    if (!actor) return null
    const selected = continuationAction(unified.postflop, profiles, rng)
    unified = playUnifiedPostflopAction(unified, selected)
  }
  if (!unified.postflop?.payouts || unified.postflop.betting.pot !== 0) throw new Error('Model hand did not settle')
  return heroWealth(unified) - before
}
function legalPreflopActions(state: MttHandState, setup: MttHandSetup, ranges: MttRangeSets): Action[] {
  const decision = getMttHeroDecision(state, setup, ranges)
  if (!decision) return []
  const actions: Action[] = ['fold', 'call']
  if (mttAggressiveTarget(state, setup, decision) !== null) actions.push('raise')
  return actions
}

/** Monte Carlo EV from the current preflop decision through full settlement.
 * Every alternative is simulated independently through the real MTT and
 * postflop engines; hidden opponent cards are redrawn for every sample. */
export function preflopModelEv(
  state: MttHandState,
  setup: MttHandSetup,
  ranges: MttRangeSets,
  profiles: Readonly<Record<string, OpponentProfile>>,
  samples = 256,
  seed = 1,
): PreflopModelResult {
  if (state.toAct === null || state.ended || state.seats[state.toAct]?.position !== state.hero) throw new Error('Preflop model requires Hero decision')
  if (!Number.isInteger(samples) || samples < 2) throw new Error('Invalid sample count')
  const actions = legalPreflopActions(state, setup, ranges)
  if (!actions.length) throw new Error('No legal preflop alternatives')
  const decision = getMttHeroDecision(state, setup, ranges)!
  const amountTo = mttAggressiveTarget(state, setup, decision) ?? undefined
  const history = state.actionHistory.map(({ position, action, amount, stack_before, stack_after, scenario, villain, effective_stack }) =>
    [position, action, amount, stack_before, stack_after, scenario, villain, effective_stack])
  const seats = state.seats.map(({ cards, position, startingStack, remainingStack, committed, streetCommitted, folded, allIn, enteredPot }) =>
    [position, position === state.hero ? cards : null, startingStack, remainingStack, committed, streetCommitted, folded, allIn, enteredPot])
  const cacheKey = JSON.stringify([state.hero, state.toAct, state.pot, state.raises, state.opener, state.aggressor, state.responder, state.acted, seats, history, setup, ranges, profiles, actions, amountTo, samples, seed])
  // No cross-request reuse. Sample chart-backed ranges in seat order with card
  // removal. Actions without an available chart are left unconditioned.
  const priors = new Map<string, WeightedRange>()
  for (const seat of state.seats) {
    if (seat.position === state.hero) continue
    const records = state.actionHistory.filter(record => record.position === seat.position)
    const profile = profiles[seat.position] ?? setup.opponents?.[seat.position]
    const modeled = records.filter(record => mttRangeForSeat([record], setup, ranges, [], profile))
    const combos = mttRangeForSeat(modeled, setup, ranges, [], profile)
    if (modeled.length && !combos) throw new Error('Observed actions have incompatible ranges')
    if (combos) {
      let total = 0
      priors.set(seat.position, { combos, cumulative: combos.map(combo => total += combo.weight) })
    }
  }
  const values = actions.map(() => [] as number[])
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < actions.length; j++) {
      const value = simulateAlternative(state, actions[j], setup, ranges, profiles, priors, seeded(seed + i * 7919 + j * 104729))
      if (value === null || !Number.isFinite(value)) throw new Error('Preflop model produced an incomplete sample')
      values[j].push(value)
    }
  }
  const means = values.map(series => series.reduce((sum, value) => sum + value, 0) / series.length)
  const errors = values.map((series, index) => {
    const mean = means[index]
    const variance = series.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, series.length - 1)
    return Math.sqrt(variance / series.length)
  })
  const best = means.indexOf(Math.max(...means))
  const result: PreflopModelResult = {
    source: 'preflop-full-hand-model', unit: 'bb', convention: 'incremental-from-decision', cacheKey,
    alternatives: actions.map((action, index) => {
      const gap = means[best] - means[index]
      const gapError = Math.sqrt(errors[best] ** 2 + errors[index] ** 2)
      return { action, amountTo: action === 'raise' ? amountTo : undefined, evBb: means[index], samples, effectiveSamples: samples, standardErrorBb: errors[index], errorBoundBb: 1.96 * errors[index], best: index === best, gapBb: gap, gapErrorBb: gapError, uncertain: gap <= 2 * gapError, method: 'model', calculation: 'preflop-full-hand-monte-carlo', runouts: samples, }
    }),
  }
  return result
}

