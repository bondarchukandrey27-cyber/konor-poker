import { describe, expect, it } from 'vitest'
import { multiwayLegalActions, playMultiwayPostflopAction, startMultiwayPostflop } from './multiwayPostflopFallback'

describe('multiway postflop fallback', () => {
  it('starts with the supplied first live actor instead of array order', () => {
    const hand = startMultiwayPostflop({
      street: 'flop',
      board: ['Qs', 'Jh', '2h'],
      firstPlayer: 'v2',
      seats: ['hero', 'v1', 'v2'].map((id) => ({ id, stack: 20, committed: 4, streetCommitted: 0 })),
      holeCards: { hero: ['As', 'Kd'], v1: ['Ac', 'Kh'], v2: ['2c', '2d'] },
    })
    expect(hand.nextPlayer).toBe('v2')
  })

  it('runs a three-player check-through across flop, turn and river', () => {
    let hand = startMultiwayPostflop({
      street: 'flop',
      board: ['Qs', 'Jh', '2h', '4c', '5d'],
      firstPlayer: 'hero',
      seats: ['hero', 'v1', 'v2'].map((id) => ({ id, stack: 20, committed: 4, streetCommitted: 0 })),
      holeCards: { hero: ['As', 'Kd'], v1: ['Ac', 'Kh'], v2: ['2c', '2d'] },
    })

    for (const street of ['flop', 'turn', 'river'] as const) {
      expect(hand.betting.street).toBe(street)
      for (let actor = 0; actor < 3; actor++) {
        const check = multiwayLegalActions(hand).find((action) => action.kind === 'check')
        expect(check).toBeDefined()
        hand = playMultiwayPostflopAction(hand, check!)
      }
    }

    expect(hand.terminal).toBe('showdown')
    expect(hand.payouts?.pots.length).toBe(1)
    expect(Object.values(hand.payouts?.payouts ?? {}).reduce((sum, value) => sum + value, 0)).toBeCloseTo(hand.payouts!.pots.reduce((sum, item) => sum + item.pot.amount, 0))
  })

  it('settles a short-stack side pot using only eligible winners', () => {
    let hand = startMultiwayPostflop({
      street: 'river',
      board: ['Qs', 'Jh', '2h', '4c', '5d'],
      firstPlayer: 'deep',
      seats: [
        { id: 'hero', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
        { id: 'short', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
        { id: 'deep', stack: 10, committed: 20, streetCommitted: 20 },
      ],
      holeCards: { hero: ['As', 'Kd'], short: ['Ac', 'Kh'], deep: ['2c', '3c'] },
    })
    // The first actor is already all-in; deep is the only live actor and can
    // check through to showdown without inventing a further bet.
    const check = multiwayLegalActions(hand).find((action) => action.kind === 'check')
    expect(check).toBeDefined()
    hand = playMultiwayPostflopAction(hand, check!)
    expect(hand.terminal).toBe('showdown')
    expect(hand.payouts?.payouts.deep).toBeGreaterThan(0)
    expect(Object.values(hand.payouts?.payouts ?? {}).reduce((sum, value) => sum + value, 0)).toBeCloseTo(hand.payouts!.pots.reduce((sum, item) => sum + item.pot.amount, 0))
    expect(hand.betting.pot).toBe(0)
    expect(hand.betting.seats.every((seat) => seat.committed === 0 && seat.streetCommitted === 0)).toBe(true)
    expect(hand.betting.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBeCloseTo(50)
  })

  it('keeps live players in the street after a short stack goes all-in', () => {
    let hand = startMultiwayPostflop({
      street: 'flop',
      board: ['Qs', 'Jh', '2h'],
      firstPlayer: 'hero',
      seats: [
        { id: 'hero', stack: 20, committed: 4, streetCommitted: 0 },
        { id: 'short', stack: 0, committed: 9, streetCommitted: 5, allIn: true },
        { id: 'deep', stack: 20, committed: 4, streetCommitted: 0 },
      ],
      holeCards: { hero: ['As', 'Kd'], short: ['Ac', 'Kh'], deep: ['2c', '3c'] },
    })
    expect(hand.nextPlayer).toBe('hero')
    const call = multiwayLegalActions(hand).find((action) => action.kind === 'call')
    expect(call).toBeDefined()
    hand = playMultiwayPostflopAction(hand, call!)
    expect(hand.betting.street).toBe('flop')
    expect(hand.nextPlayer).toBe('deep')
  })

  it('accepts an arbitrary legal full bet size within the slider interval', () => {
    const hand = startMultiwayPostflop({
      street: 'flop',
      board: ['Qs', 'Jh', '2h'],
      firstPlayer: 'hero',
      seats: [
        { id: 'hero', stack: 20, committed: 4, streetCommitted: 0 },
        { id: 'villain', stack: 20, committed: 4, streetCommitted: 0 },
      ],
      holeCards: { hero: ['As', 'Kd'], villain: ['Ac', 'Kh'] },
    })
    const next = playMultiwayPostflopAction(hand, { kind: 'bet', amountTo: 2.3, amount: 2.3, fullRaise: true })
    expect(next.betting.seats.find((seat) => seat.id === 'hero')?.streetCommitted).toBeCloseTo(2.3)
    expect(next.nextPlayer).toBe('villain')
  })

  it('settles immediately when every postflop participant is already all-in', () => {
    const hand = startMultiwayPostflop({
      street: 'flop',
      board: ['Qs', 'Jh', '2h', '4c', '5d'],
      firstPlayer: 'hero',
      seats: [
        { id: 'hero', stack: 0, committed: 8, streetCommitted: 0, allIn: true },
        { id: 'v1', stack: 0, committed: 8, streetCommitted: 0, allIn: true },
        { id: 'v2', stack: 0, committed: 8, streetCommitted: 0, allIn: true },
      ],
      holeCards: { hero: ['As', 'Kd'], v1: ['Ac', 'Kh'], v2: ['2c', '2d'] },
    })
    expect(hand.terminal).toBe('showdown')
    expect(hand.nextPlayer).toBeNull()
    expect(Object.values(hand.payouts?.payouts ?? {}).reduce((sum, value) => sum + value, 0)).toBeCloseTo(hand.payouts!.pots.reduce((sum, item) => sum + item.pot.amount, 0))
    expect(hand.betting.pot).toBe(0)
    expect(hand.betting.seats.every((seat) => seat.committed === 0)).toBe(true)
  })

  it('splits a tied main pot and preserves the full chip ledger', () => {
    const hand = startMultiwayPostflop({
      street: 'river',
      board: ['As', 'Ks', 'Qs', 'Js', '2d'],
      firstPlayer: 'hero',
      seats: [
        { id: 'hero', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
        { id: 'v1', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
        { id: 'v2', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      ],
      holeCards: { hero: ['Td', '9d'], v1: ['Tc', '9c'], v2: ['2c', '2h'] },
    })
    expect(hand.terminal).toBe('showdown')
    expect(hand.payouts?.payouts.hero).toBeCloseTo(15)
    expect(hand.payouts?.payouts.v1).toBeCloseTo(15)
    expect(hand.payouts?.payouts.v2 ?? 0).toBeCloseTo(0)
    expect(hand.betting.pot).toBe(0)
    expect(hand.betting.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBeCloseTo(30)
  })
})
