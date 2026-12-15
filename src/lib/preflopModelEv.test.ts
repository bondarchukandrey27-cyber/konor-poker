import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createOpponentPool } from './intelligentOpponents'
import { generateInteractiveMttHand, type MttRangeSets } from './mttHandSim'
import { preflopModelEv, settledPreflopHeroStack } from './preflopModelEv'
import { currentPreflopPrice } from './preflopModelWorkerClient'
import { playUnifiedPostflopAction, transitionPreflopToPostflop, unifiedLegalActions } from './unifiedHandEngine'

const ranges: MttRangeSets = { 20: JSON.parse(readFileSync('public/ranges/MTT_20_GTO.json', 'utf8')) }

it('prices every legal preflop alternative through a full randomized hand', () => {
  let seed = 611
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const setup = { players: 6 as const, rangeType: 'gto' as const, seat: 'BB' as const, stacks: [20, 20, 20, 20, 20, 20], allowMultiway: true }
  const state = generateInteractiveMttHand(setup, ranges, rng, 1000).hand
  const pool = createOpponentPool()
  const profiles = Object.fromEntries(state.seats.filter(seat => seat.position !== state.hero).map((seat, index) => [seat.position, pool[index % pool.length]]))
  const result = preflopModelEv(state, setup, ranges, profiles, 4, 91)
  expect(result.source).toBe('preflop-full-hand-model')
  expect(result.alternatives.length).toBeGreaterThanOrEqual(2)
  expect(result.alternatives.every(term => term.method === 'model' && term.calculation === 'preflop-full-hand-monte-carlo')).toBe(true)
  expect(result.alternatives.every(term => Number.isFinite(term.evBb) && Number.isFinite(term.standardErrorBb) && term.runouts === 4)).toBe(true)
  expect(result.alternatives.some(term => term.best)).toBe(true)
}, 120000)

const setup = { players: 6 as const, rangeType: 'gto' as const, seat: 'BB' as const, allowMultiway: true }
function fixture() {
  let seed = 611
  return generateInteractiveMttHand(setup, ranges, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }, 1000).hand
}

it('prices actor zero and rejects a stale response after a state, setup or range change', () => {
  const original = fixture()
  const offset = original.toAct!
  const hand = { ...original, toAct: 0, seats: [...original.seats.slice(offset), ...original.seats.slice(0, offset)] }
  const result = preflopModelEv(hand, setup, ranges, {}, 8, 91)
  const node = { hand, setup, ranges, result }
  expect(currentPreflopPrice(node, hand, setup, ranges)).toBe(result)
  expect(currentPreflopPrice(node, { ...hand }, setup, ranges)).toBeNull()
  expect(currentPreflopPrice(node, hand, { ...setup }, ranges)).toBeNull()
  expect(currentPreflopPrice(node, hand, setup, { ...ranges })).toBeNull()
})

it('binds calculation identity to public inputs and ignores actual hidden cards', () => {
  const hand = fixture()
  const hidden = hand.seats.filter(seat => seat.position !== hand.hero)
  const swapped = { ...hand, seats: hand.seats.map(seat => {
    if (seat.position === hand.hero) return seat
    const other = hidden[(hidden.indexOf(seat) + 1) % hidden.length]
    return { ...seat, cards: other.cards, hand: other.hand }
  }) }
  const result = preflopModelEv(hand, setup, ranges, {}, 8, 91)
  expect(preflopModelEv(swapped, setup, ranges, {}, 8, 91)).toEqual(result)
  const changed = { ...hand, actionHistory: hand.actionHistory.map(record => ({ ...record, stack_before: record.stack_before + 1 })) }
  expect(preflopModelEv(changed, setup, ranges, {}, 8, 91).cacheKey).not.toBe(result.cacheKey)
  const differentHero = { ...hand, seats: hand.seats.map(seat => seat.position === hand.hero
    ? { ...seat, cards: hidden[0].cards, hand: hidden[0].hand } : seat) }
  expect(preflopModelEv(differentHero, setup, ranges, {}, 8, 91).cacheKey).not.toBe(result.cacheKey)
  expect(preflopModelEv(hand, { ...setup, stacks: [25, 25, 25, 25, 25, 25] }, ranges, {}, 8, 91).cacheKey).not.toBe(result.cacheKey)
})

it('credits a won pot once and refuses to settle an unsupported state', () => {
  const hand = fixture()
  const end = { ...hand, ended: true, toAct: null, pot: 3.5, endReason: 'uncontested',
    seats: hand.seats.map(seat => ({ ...seat, folded: seat.position !== hand.hero, remainingStack: 17.5 })) }
  expect(settledPreflopHeroStack(end)).toBe(21)
  expect(settledPreflopHeroStack({ ...end, endReason: 'unsupported-range', unsupportedReason: 'missing chart' })).toBeNull()
  expect(() => transitionPreflopToPostflop({ ...end, validFlop: true })).toThrow()
})

it('settles three players from a completed preflop ledger without the heads-up chart flag', () => {
  const hand = fixture()
  const end = {
    ...hand, ended: true, toAct: null, validFlop: false, endReason: 'preflop-complete', pot: 9,
    seats: hand.seats.map((seat, index) => ({ ...seat, startingStack: 20, committed: index < 3 ? 3 : 0,
      remainingStack: index < 3 ? 17 : 20, folded: index >= 3, allIn: false })),
  }
  let unified = transitionPreflopToPostflop(end, {}, () => 0.25)
  const streets = new Set<string>()
  while (unified.phase !== 'complete') {
    streets.add(unified.phase)
    unified = playUnifiedPostflopAction(unified, unifiedLegalActions(unified).find(action => action.kind === 'check')!)
  }
  expect([...streets]).toEqual(['flop', 'turn', 'river'])
  expect(unified.postflop!.betting.pot).toBe(0)
  expect(unified.postflop!.betting.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBeCloseTo(120)
})
