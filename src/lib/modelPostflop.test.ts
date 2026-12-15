import { expect, it } from 'vitest'
import { continuationEv } from './continuationEv'
import type { MttHandState } from './mttHandSim'
import { modelPostflopHistory, movesFromSolverLine, publicModelInput, replayModelMoves } from './modelPostflop'
import { computeProfileStats } from './profileStats'
import { transitionPreflopToPostflop, unifiedLegalActions } from './unifiedHandEngine'

const board = ['2d', '7h', '9s', 'Td', '3d']
function fixture(multiway = false): MttHandState {
  const players = [
    { position: 'BB', cards: [{ rank: 'A', suit: 's' }, { rank: 'A', suit: 'd' }], startingStack: 20, committed: 3, folded: false },
    { position: 'CO', cards: [{ rank: 'Q', suit: 's' }, { rank: 'J', suit: 's' }], startingStack: 2, committed: multiway ? 2 : 0, folded: !multiway },
    { position: 'BTN', cards: [{ rank: 'K', suit: 'h' }, { rank: 'Q', suit: 'h' }], startingStack: 20, committed: 2, folded: false },
    { position: 'SB', cards: [{ rank: '2', suit: 's' }, { rank: '3', suit: 's' }], startingStack: 20, committed: 0.5, folded: true },
  ] as const
  const seats = players.map(seat => ({
    ...seat, cards: seat.cards.map(card => ({ ...card })) as MttHandState['seats'][number]['cards'],
    remainingStack: seat.startingStack - seat.committed, streetCommitted: 0, hand: '',
    enteredPot: !seat.folded, allIn: seat.startingStack === seat.committed,
  }))
  return { hero: 'BB', seats, ended: true, endReason: 'preflop-complete', validFlop: !multiway,
    toAct: null, raises: 1, acted: [], pot: seats.reduce((sum, seat) => sum + seat.committed, 0), actionHistory: [] }
}

it('restores an exported sized action, dead money and the original board through all streets', () => {
  const original = transitionPreflopToPostflop(fixture(), {}, () => 0, board)
  const resumed = replayModelMoves(original, movesFromSolverLine('bet:3.10,call,Td,check,check,3d'))
  expect(resumed.phase).toBe('river')
  expect(resumed.postflop!.board).toEqual(board)
  expect(resumed.postflop!.holeCards).toEqual(original.postflop!.holeCards)
  expect(resumed.postflop!.betting.pot).toBeCloseTo(11.7)
  expect(resumed.postflop!.publicLine).toHaveLength(4)
  const terminal = replayModelMoves(resumed, movesFromSolverLine('check,check'))
  expect(terminal.phase).toBe('complete')
  expect(terminal.postflop!.betting.pot).toBe(0)
  expect(terminal.postflop!.payouts!.payouts.BB).toBeCloseTo(11.7)
})

it('prices every action from public information and saves Model EV without frequencies', () => {
  const live = transitionPreflopToPostflop(fixture(true), {}, () => 0, board)
  const publicHand = publicModelInput(live.postflop!)
  expect(publicHand.board).toEqual(board.slice(0, 3))
  expect(Object.keys(publicHand.holeCards)).toEqual(['BB'])
  const terms = continuationEv(publicHand, {}, 1024, 634, 'sample')
  expect(terms.map(term => term.action)).toEqual(unifiedLegalActions(live))
  const record = modelPostflopHistory(terms, terms[0].best, publicHand.betting.pot)
  expect(record.action_evs.every(Number.isFinite)).toBe(true)
  expect(record.ev_standard_errors_bb.every(Number.isFinite)).toBe(true)
  expect(record.ev_source).toBe('postflop-continuation-model')
  expect(record).not.toHaveProperty('action_frequencies')
  const stats = computeProfileStats([{ is_correct: true, hero_position: 'BB',
    actions: [{ ...record, rating_version: 'model-ev-v1', street: 'flop', action_kind: 'check' }] }])
  expect(stats.ratedDecisions).toBe(1)
  expect(stats.modelEvDecisions).toBe(1)
  expect(stats.byStreet.flop.decisions).toBe(1)
})

it('pays a main pot with the BB ante and a side pot only to eligible seats', () => {
  const preflop = fixture(true)
  // The BB ante is already part of the 3 BB paid by BB. The CO is all-in for 2 BB.
  preflop.seats.find(seat => seat.position === 'BB')!.streetCommitted = 2
  const initial = transitionPreflopToPostflop(preflop, {}, () => 0,
    ['Qd', 'Jd', '9s', '4h', '3c'])
  const terminal = replayModelMoves(initial, movesFromSolverLine('check,check,check,check,bet:3.00,call'))
  expect(terminal.postflop!.payouts!.pots.at(-1)?.pot).toMatchObject({ amount: 6, eligible: ['BB', 'BTN'] })
  expect(terminal.postflop!.payouts!.payouts).toEqual({ CO: 7.5, BB: 6 })
  expect(terminal.postflop!.betting.pot).toBe(0)
  expect(terminal.postflop!.betting.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBeCloseTo(62)
})
