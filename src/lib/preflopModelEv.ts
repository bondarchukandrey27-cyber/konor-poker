import { DECK, handOf, type HoleCards, type Rng } from './cards'
import { continuationAction } from './continuationEv'
import type { OpponentProfile } from './intelligentOpponents'
import { chooseMttAction } from './mttRanges'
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
import { playMultiwayPostflopAction } from './multiwayPostflopFallback'
import { transitionPreflopToPostflop, type UnifiedHandState } from './unifiedHandEngine'

export interface PreflopModelAlternative {
  action: Action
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

const cache = new Map<string, PreflopModelResult>()

function seeded(seed: number): Rng {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

function cloneWithRandomUnknownCards(state: MttHandState, rng: Rng): MttHandState {
  const hero = state.seats.find(seat => seat.position === state.hero)
  if (!hero) throw new Error('Hero seat is missing')
  const heroCards = hero.cards.map(card => `${card.rank}${card.suit}`)
  const used = new Set(heroCards)
  const deck = DECK.map(card => `${card.rank}${card.suit}`).filter(card => !used.has(card))
  const seats = state.seats.map(seat => {
    if (seat.position === state.hero) return { ...seat, cards: seat.cards.map(card => ({ ...card })) as HoleCards }
    const first = deck.splice(Math.floor(rng() * deck.length), 1)[0]
    const second = deck.splice(Math.floor(rng() * deck.length), 1)[0]
    if (!first || !second) throw new Error('Insufficient unseen cards')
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

function simulateAlternative(
  initial: MttHandState,
  action: Action,
  setup: MttHandSetup,
  ranges: MttRangeSets,
  profiles: Readonly<Record<string, OpponentProfile>>,
  rng: Rng,
): number | null {
  const randomized = cloneWithRandomUnknownCards(initial, rng)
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
      state = playMttHeroAction(state, configured, ranges, chooseMttAction(decision.weights, rng), rng)
    } else {
      state = playMttBotAction(state, configured, ranges, rng)
    }
  }
  if (state.ended && !state.validFlop) return heroWealth(state) - before
  if (!state.validFlop) return null
  let unified = transitionPreflopToPostflop(state, profiles, rng)
  for (let step = 0; !unified.postflop?.terminal; step++) {
    if (step >= 256 || !unified.postflop) throw new Error('Postflop model exceeded action bound')
    const actor = unified.postflop.nextPlayer
    if (!actor) return null
    const selected = continuationAction(unified.postflop, profiles, rng)
    unified = { ...unified, postflop: playMultiwayPostflopAction(unified.postflop, selected), phase: unified.postflop.terminal ? 'complete' : unified.postflop.betting.street }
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
  if (!state.toAct || state.ended || state.seats[state.toAct]?.position !== state.hero) throw new Error('Preflop model requires Hero decision')
  if (!Number.isInteger(samples) || samples < 2) throw new Error('Invalid sample count')
  const actions = legalPreflopActions(state, setup, ranges)
  if (!actions.length) throw new Error('No legal preflop alternatives')
  const profileKey = Object.entries(profiles).sort(([a], [b]) => a.localeCompare(b)).map(([id, profile]) => [id, profile.id, profile.archetype, profile.variant, profile.base, profile.stats])
  // The seed and opponent model are part of a reproducible Model EV result;
  // omitting either would allow a cached result to silently cross profiles.
  const cacheKey = JSON.stringify([state.hero, state.toAct, state.pot, state.raises, setup.players, setup.rangeType, state.seats.map(seat => [seat.position, seat.remainingStack, seat.committed, seat.streetCommitted, seat.folded, seat.allIn]), actions, samples, seed, profileKey])
  const previous = cache.get(cacheKey)
  if (previous) return previous
  const values = actions.map(() => [] as number[])
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < actions.length; j++) {
      const value = simulateAlternative(state, actions[j], setup, ranges, profiles, seeded(seed + i * 7919 + j * 104729))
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
      return { action, evBb: means[index], samples, effectiveSamples: samples, standardErrorBb: errors[index], errorBoundBb: 1.96 * errors[index], best: index === best, gapBb: gap, gapErrorBb: gapError, uncertain: gap <= 2 * gapError, method: 'model', calculation: 'preflop-full-hand-monte-carlo', runouts: samples, }
    }),
  }
  cache.set(cacheKey, result)
  return result
}

export function clearPreflopModelCache(): void { cache.clear() }

