import { expect, it } from 'vitest'
import { multiwayLegalActions, startMultiwayPostflop } from './multiwayPostflopFallback'

it('settles an all-in and folded-seat edge path with payouts', () => {
  const hand = startMultiwayPostflop({
    seats: [
      { id: 'SB', stack: 0, committed: 5, streetCommitted: 5, allIn: true },
      { id: 'BB', stack: 0, committed: 5, streetCommitted: 5, allIn: true },
      { id: 'BTN', stack: 2, committed: 0, streetCommitted: 0, folded: true },
    ],
    board: ['As','Kd','7c','2h','3s'], street: 'river', firstPlayer: 'SB',
    holeCards: { SB: ['Ah','Qh'], BB: ['Kc','Qc'] },
  })
  expect(hand.terminal).toBe('showdown')
  expect(hand.nextPlayer).toBeNull()
  expect(hand.payouts).toBeDefined()
  expect(hand.betting.pot).toBe(0)
  expect(multiwayLegalActions(hand)).toEqual([])
})

it('settles the final actor after the only opponent has folded', () => {
  const hand = startMultiwayPostflop({
    seats: [
      { id: 'SB', stack: 2, committed: 3, streetCommitted: 3 },
      { id: 'BB', stack: 2, committed: 3, streetCommitted: 3, folded: true },
    ],
    board: ['As','Kd','7c','2h','3s'], street: 'river', firstPlayer: 'SB',
    holeCards: { SB: ['Ah','Qh'], BB: ['Kc','Qc'] },
  })
  expect(hand.terminal).toBe('uncontested')
  expect(hand.payouts?.payouts).toEqual({ SB: 6 })
  expect(hand.betting.pot).toBe(0)
  expect(multiwayLegalActions(hand)).toEqual([])
})
