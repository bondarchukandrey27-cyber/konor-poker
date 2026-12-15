import { describe, expect, it } from 'vitest'
import { applyBettingAction, createBettingState, legalPostflopActions } from './postflopBetting'
import { assertCompleteEvCoverage } from './continuationEv'

describe('EV action identity and betting integrity', () => {
  const shortShoveState = () => createBettingState([
    { id: 'A', stack: 20, committed: 4, streetCommitted: 4, raiseAllowed: false },
    { id: 'B', stack: 5, committed: 0, streetCommitted: 0 },
    { id: 'C', stack: 20, committed: 4, streetCommitted: 4, raiseAllowed: false },
  ], 'turn', 4)

  it('does not accept a short shove falsely marked as a full raise', () => {
    const state = shortShoveState()
    const shove = legalPostflopActions(state, 'B').find(a => a.kind === 'allin')!
    if (shove.kind !== 'allin') throw Error('Expected shove')
    expect(shove.fullRaise).toBe(false)
    expect(() => applyBettingAction(state, 'B', { ...shove, fullRaise: true })).toThrow('Illegal betting action')
    const next = applyBettingAction(state, 'B', shove)
    expect(next.lastFullRaise).toBe(4)
    expect(legalPostflopActions(next, 'A').map(a => a.kind)).toEqual(['fold', 'call'])
  })

  it('rejects mismatched amounts on listed calls and all-ins', () => {
    const state = shortShoveState()
    const shove = legalPostflopActions(state, 'B').find(a => a.kind === 'allin')!
    if (shove.kind !== 'allin') throw Error('Expected shove')
    expect(() => applyBettingAction(state, 'B', { ...shove, amount: 1 })).toThrow('Illegal betting action')
    expect(() => applyBettingAction(state, 'B', { kind: 'call', amount: 0 })).toThrow('Illegal betting action')
    expect(applyBettingAction(state, 'B', { kind: 'call', amount: 4 }).pot).toBe(12)
  })

  it('rejects custom bets from a folded seat', () => {
    const state = createBettingState([
      { id: 'A', stack: 20, committed: 2, streetCommitted: 0, folded: true },
      { id: 'B', stack: 20, committed: 2, streetCommitted: 0 },
      { id: 'C', stack: 20, committed: 2, streetCommitted: 0 },
    ], 'turn')
    expect(() => applyBettingAction(state, 'A', { kind: 'bet', amountTo: 3, amount: 3, fullRaise: true })).toThrow('Illegal betting action')
  })

  it('rejects prices attached to the wrong call amount or raise flag', () => {
    const state = shortShoveState()
    const actions = legalPostflopActions(state, 'B')
    const terms = actions.map(action => ({ action, evBb: 0, standardErrorBb: 0 }))
    expect(assertCompleteEvCoverage(actions, terms)).toEqual(terms)
    const call = terms.map(term => term.action.kind === 'call' ? { ...term, action: { ...term.action, amount: 1 } } : term)
    expect(() => assertCompleteEvCoverage(actions, call)).toThrow('coverage')
    const shove = terms.map(term => term.action.kind === 'allin' ? { ...term, action: { ...term.action, fullRaise: true } } : term)
    expect(() => assertCompleteEvCoverage(actions, shove)).toThrow('coverage')
    expect(() => assertCompleteEvCoverage(actions, terms.map(term => ({ ...term, standardErrorBb: -1 })))).toThrow('coverage')
    const nan = terms.map(term => term.action.kind === 'allin' ? { ...term, action: { ...term.action, amountTo: NaN } } : term)
    expect(() => assertCompleteEvCoverage(actions, nan)).toThrow('coverage')
  })
})
