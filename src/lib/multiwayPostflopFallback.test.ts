import { expect, it } from 'vitest'
import { multiwayLegalActions, playMultiwayPostflopAction, startMultiwayPostflop } from './multiwayPostflopFallback'

it('settles an all-in and folded-seat edge path instead of returning an unpriced pseudo-showdown', () => {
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

it('settles when the final actor has no legal continuation after a fold', () => {
  const hand = startMultiwayPostflop({
    seats: [
      { id: 'SB', stack: 2, committed: 3, streetCommitted: 3 },
      { id: 'BB', stack: 2, committed: 3, streetCommitted: 3, folded: true },
    ],
    board: ['As','Kd','7c','2h','3s'], street: 'river', firstPlayer: 'SB',
    holeCards: { SB: ['Ah','Qh'], BB: ['Kc','Qc'] },
  })
  const ended = playMultiwayPostflopAction(hand, { kind: 'check' })
  expect(ended.terminal).toBe('uncontested')
  expect(ended.payouts).toBeDefined()
  expect(ended.betting.pot).toBe(0)
})
