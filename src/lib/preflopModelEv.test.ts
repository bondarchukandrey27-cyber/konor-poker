import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createOpponentPool } from './intelligentOpponents'
import { generateInteractiveMttHand, type MttRangeSets } from './mttHandSim'
import { preflopModelEv } from './preflopModelEv'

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
