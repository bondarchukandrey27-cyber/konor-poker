import { expect, it } from 'vitest'
import { continuationEv } from './continuationEv'
import { startMultiwayPostflop } from './multiwayPostflopFallback'
import { createOpponentPool } from './intelligentOpponents'

const hand = startMultiwayPostflop({
  seats: [
    { id: 'BB', stack: 6, committed: 2, streetCommitted: 0 },
    { id: 'BTN', stack: 0, committed: 8, streetCommitted: 6, allIn: true },
  ],
  board: ['As','Ks','Qs','Js','Ts'], street: 'river', firstPlayer: 'BB',
  holeCards: { BB: ['2h','3d'], BTN: ['5d','8d'] },
})

it('prices an inevitable split from the decision point', () => {
  const terms = continuationEv(hand, {}, 16, 4)
  expect(terms.map(t => [t.action.kind, t.evBb])).toEqual([['fold',0],['call',2]])
})

it('reprices all flop alternatives without reading the runout or actual opponents', () => {
  const [BTN, SB] = createOpponentPool()
  const flop = startMultiwayPostflop({
    seats: ['SB','BB','BTN'].map(id => ({ id, stack: 6, committed: 2, streetCommitted: 0 })),
    board: hand.board, street: 'flop', firstPlayer: 'BB', holeCards: hand.holeCards,
  })
  const terms = continuationEv(flop, { BTN, SB }, 24, 98)
  expect(terms.map(t => t.action.kind)).toEqual(['check','bet','bet','allin'])
  expect(terms).toEqual(continuationEv({ ...flop, board: flop.board.slice(0,3), holeCards: { BB: ['2h','3d'] } }, { BTN, SB }, 24, 98))
  expect(terms.every(t => t.evBb >= -6 && t.evBb <= 18 && t.standardErrorBb >= 0)).toBe(true)
})
