import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { generateMttHand, type MttRangeSets } from './mttHandSim'
import { createOpponentPool } from './intelligentOpponents'
import { transitionPreflopToPostflop, unifiedLegalActions, playUnifiedPostflopAction } from './unifiedHandEngine'

const ranges: MttRangeSets = { 20: JSON.parse(readFileSync('public/ranges/MTT_20_GTO.json', 'utf8')) }
const cards = (seed: { value: number }) => {
  seed.value = (Math.imul(seed.value, 1664525) + 1013904223) >>> 0
  return seed.value / 4294967296
}

it('transitions real preflop ledgers without redealing cards or chips', () => {
  const seed = { value: 9127 }
  const pool = createOpponentPool()
  for (const count of [10, 100, 1000]) {
    let accepted = 0
    for (let i = 0; i < count; i++) {
      const setup = { players: 6 as const, rangeType: 'gto' as const, seat: 'BB' as const, stacks: [20, 20, 20, 20, 20, 20], allowMultiway: true }
      const generated = generateMttHand(setup, ranges, () => cards(seed))
      if (!generated.hand.validFlop) continue
      const before = generated.hand.seats.flatMap(seat => seat.cards.map(card => `${card.rank}${card.suit}`))
      const unified = transitionPreflopToPostflop(generated.hand, { BB: pool[i % pool.length] }, () => cards(seed))
      expect(unified.postflop).toBeTruthy()
      const after = Object.values(unified.postflop!.holeCards).flat()
      expect(new Set(after).size).toBe(after.length)
      expect(new Set(before)).toEqual(new Set(after))
      expect(unified.chipLedger).toBeCloseTo(generated.hand.seats.reduce((sum, seat) => sum + seat.startingStack, 0), 7)
      let hand = unified
      for (let step = 0; !hand.postflop!.terminal && step < 128; step++) {
        const legal = unifiedLegalActions(hand)
        expect(legal.length).toBeGreaterThan(0)
        hand = playUnifiedPostflopAction(hand, legal[Math.floor(cards(seed) * legal.length)])
      }
      expect(hand.postflop!.terminal).toBeTruthy()
      expect(hand.postflop!.betting.pot, JSON.stringify({ terminal: hand.postflop!.terminal, board: hand.postflop!.board, holes: hand.postflop!.holeCards, seats: hand.postflop!.betting.seats, payouts: hand.postflop!.payouts })).toBe(0)
      accepted++
    }
    expect(accepted).toBe(count)
  }
}, 180000)
