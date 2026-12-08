import { describe, expect, it } from 'vitest'
import { startMttHand } from './mttHandSim'
import { positionsFor } from './positions'

describe('heads-up Duel table', () => {
  it('deals BTN/BB, posts heads-up blinds and pauses at the hero decision', () => {
    const [button, bigBlind] = positionsFor(2)
    const hand = startMttHand({
      players: 2,
      rangeType: 'gto',
      seat: button,
      stacks: [25, 25],
      allowMultiway: false,
    }, () => 0.17, {}, true)

    expect(hand.seats).toHaveLength(2)
    expect(hand.seats.map((seat) => seat.position)).toEqual([button, bigBlind])
    expect(hand.hero).toBe(button)
    expect(hand.toAct).toBe(0)
    expect(hand.seats[0].streetCommitted).toBe(0.5)
    expect(hand.seats[1].streetCommitted).toBe(1)
    // MTT setup includes the existing one-BB big-blind ante.
    expect(hand.pot).toBe(2.5)
    expect(hand.seats[0].cards).not.toEqual(hand.seats[1].cards)
    expect(hand.seats[0].startingStack).toBe(25)
  })
})
