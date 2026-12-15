import { expect, it } from 'vitest'
import { dealPricedHand } from './pricedHand'
import { inspectBettingGraph } from './bettingCoverage'

it('walks each distinct ledger including all re-raises before accepting a stack set', () => {
  for (const players of [2,3] as const) {
    const game = dealPricedHand(players, () => 0, 2)
    const coverage = inspectBettingGraph(game.hand)
    console.log(players, coverage)
    expect(coverage.depth).toBeLessThan(256)
    expect(coverage.settlements).toBeGreaterThan(0)
    const stacks = new Set<string>()
    const count = players === 2 ? 6 : 7
    for (let i=0;i<count;i++) {
      const deep = dealPricedHand(players, () => (i+.5)/count, 2)
      stacks.add(deep.hand.betting.seats.map(s => s.stack+s.committed).join('/'))
    }
    console.log(stacks)
    expect(stacks.has('5/5')).toBe(false)
    expect(stacks.size).toBe(count)
  }
}, 90000)
