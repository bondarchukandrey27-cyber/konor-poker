import { describe, expect, it } from 'vitest'
import {
  advanceBettingStreet,
  applyBettingAction,
  callAmount,
  buildSidePots,
  createBettingState,
  isBettingRoundComplete,
  legalPostflopActions,
  liveBet,
  nextBettingActor,
  refundUncalledContribution,
  settleSidePots,
  settleSidePotsAtShowdown,
  validateBettingState,
} from './postflopBetting'

const handStart = () => createBettingState([
  { id: 'hero', stack: 19, committed: 2, streetCommitted: 1 }, // BB plus dead ante
  { id: 'villain', stack: 18, committed: 2, streetCommitted: 2 },
  { id: 'short', stack: 3, committed: 0, streetCommitted: 0 },
])

describe('MTT postflop betting ledger', () => {
  it('builds main and side pots with folded chips included but no folded eligibility', () => {
    const state = createBettingState([
      { id: 'hero', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'caller', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'deep', stack: 20, committed: 30, streetCommitted: 10 },
      { id: 'folded', stack: 20, committed: 15, streetCommitted: 0, folded: true },
    ], 'river')
    expect(buildSidePots(state)).toEqual([
      { amount: 40, eligible: ['hero', 'caller', 'deep'], cap: 10 },
      { amount: 10, eligible: ['deep'], cap: 15 },
      { amount: 15, eligible: ['deep'], cap: 30 },
    ])
  })

  it('settles side pots only among eligible winners and splits ties deterministically', () => {
    const state = createBettingState([
      { id: 'hero', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'caller', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'deep', stack: 20, committed: 30, streetCommitted: 10 },
      { id: 'folded', stack: 20, committed: 15, streetCommitted: 0, folded: true },
    ], 'river')
    const result = settleSidePots(buildSidePots(state), [ ['hero', 'caller'], ['deep', 'folded'], ['deep'] ])
    expect(result.payouts).toEqual({ hero: 20, caller: 20, deep: 25 })
    expect(result.pots[1].winners).toEqual(['deep'])
  })

  it('settles each pot from actual multiway showdown cards', () => {
    const state = createBettingState([
      { id: 'hero', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'caller', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'deep', stack: 20, committed: 30, streetCommitted: 10 },
      { id: 'folded', stack: 20, committed: 15, streetCommitted: 0, folded: true },
    ], 'river')
    const result = settleSidePotsAtShowdown(buildSidePots(state), {
      hero: ['As', 'Kd'], caller: ['Ah', 'Kc'], deep: ['2c', '3c'], folded: ['Qh', 'Qd'],
    }, ['Qs', 'Jd', 'Ts', '4c', '5h'])
    expect(result.payouts).toEqual({ hero: 20, caller: 20, deep: 25 })
    expect(Object.values(result.payouts).reduce((sum, amount) => sum + amount, 0))
      .toBeCloseTo(buildSidePots(state).reduce((sum, pot) => sum + pot.amount, 0))
  })

  it.each(['flop', 'turn', 'river'] as const)('waits for every live player after a %s bet', (street) => {
    let state = createBettingState(['hero', 'v1', 'v2'].map((id) => ({ id, stack: 20, committed: 4, streetCommitted: 0 })), street)
    const bet = legalPostflopActions(state, 'hero').find((action) => action.kind === 'bet')!
    state = applyBettingAction(state, 'hero', bet)
    expect(nextBettingActor(state, 'hero')).toBe('v1')
    state = applyBettingAction(state, 'v1', legalPostflopActions(state, 'v1').find((action) => action.kind === 'call')!)
    expect(isBettingRoundComplete(state)).toBe(false)
    expect(nextBettingActor(state, 'v1')).toBe('v2')
    state = applyBettingAction(state, 'v2', legalPostflopActions(state, 'v2').find((action) => action.kind === 'call')!)
    expect(isBettingRoundComplete(state)).toBe(true)
    expect(nextBettingActor(state, 'v2')).toBeNull()
    expect(legalPostflopActions(state, 'hero')).toEqual([])
    expect(legalPostflopActions(state, 'v1')).toEqual([])
  })

  it('keeps the hero waiting after a multiway raise and closes after an all-in call', () => {
    let state = createBettingState([
      { id: 'hero', stack: 12, committed: 0, streetCommitted: 0 },
      { id: 'raiser', stack: 12, committed: 0, streetCommitted: 0 },
      { id: 'short', stack: 2, committed: 0, streetCommitted: 0 },
    ], 'turn')
    state = applyBettingAction(state, 'hero', { kind: 'bet', amountTo: 2.8, amount: 2.8, fullRaise: true })
    state = applyBettingAction(state, 'raiser', legalPostflopActions(state, 'raiser').find((action) => action.kind === 'raise')!)
    state = applyBettingAction(state, 'short', legalPostflopActions(state, 'short').find((action) => action.kind === 'call')!)
    expect(state.seats.find((seat) => seat.id === 'short')?.allIn).toBe(true)
    expect(nextBettingActor(state, 'short')).toBe('hero')
    expect(callAmount(state, 'hero')).toBeGreaterThan(0)
    state = applyBettingAction(state, 'hero', legalPostflopActions(state, 'hero').find((action) => action.kind === 'call')!)
    expect(isBettingRoundComplete(state)).toBe(true)
  })
  it.each(['flop', 'turn', 'river'] as const)('offers independent legal choices on the %s', (street) => {
    const state = createBettingState([
      { id: 'hero', stack: 20, committed: 0, streetCommitted: 0 },
      { id: 'villain', stack: 20, committed: 0, streetCommitted: 0 },
    ], street)
    state.pot = 6
    const actions = legalPostflopActions(state, 'hero')
    expect(actions.map((action) => action.kind)).toEqual(['check', 'bet', 'bet', 'allin'])
    expect(actions.filter((action) => action.kind === 'bet')).toHaveLength(2)
  })

  it('does not count dead ante toward the call and a call never raises', () => {
    const state = handStart()
    expect(state.pot).toBe(4)
    expect(liveBet(state)).toBe(2)
    expect(callAmount(state, 'hero')).toBe(1)
    const called = applyBettingAction(state, 'hero', legalPostflopActions(state, 'hero').find((item) => item.kind === 'call')!)
    expect(called.seats.find((seat) => seat.id === 'hero')?.streetCommitted).toBe(2)
    expect(liveBet(called)).toBe(2)
    expect(called.pot).toBe(5)
  })

  it('offers fold/call/raises when facing a bet, including a short all-in call', () => {
    const state = createBettingState([
      { id: 'hero', stack: 2, committed: 0, streetCommitted: 0 },
      { id: 'villain', stack: 10, committed: 4, streetCommitted: 4 },
    ], 'turn', 2)
    expect(callAmount(state, 'hero')).toBe(2)
    expect(legalPostflopActions(state, 'hero').map((action) => action.kind)).toEqual(['fold', 'call'])
    const allInCall = applyBettingAction(state, 'hero', { kind: 'call', amount: 2 })
    expect(allInCall.seats[0].stack).toBe(0)
    expect(allInCall.seats[0].streetCommitted).toBe(2)
    expect(allInCall.seats[0].committed + allInCall.seats[0].stack).toBe(2)
  })

  it('tracks calls, full raises, short all-ins, and total chips across all streets', () => {
    let state = advanceBettingStreet(handStart())
    const totalChips = state.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)
    const flopBet = legalPostflopActions(state, 'hero').find((action) => action.kind === 'bet')!
    if (!('amount' in flopBet)) throw new Error('Expected a sized flop bet')
    state = applyBettingAction(state, 'hero', flopBet)
    expect(state.pot).toBe(4 + flopBet.amount)
    expect(state.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)).toBe(totalChips)

    const flopRaise = legalPostflopActions(state, 'villain').find((action) => action.kind === 'raise')
    expect(flopRaise).toBeDefined()
    state = applyBettingAction(state, 'villain', flopRaise!)
    const shortCall = legalPostflopActions(state, 'short').find((action) => action.kind === 'call')
    expect(shortCall?.amount).toBeGreaterThan(0)
    state = applyBettingAction(state, 'short', shortCall!)
    expect(state.seats.find((seat) => seat.id === 'short')?.stack).toBeGreaterThanOrEqual(0)

    for (const street of ['turn', 'river'] as const) {
      state = advanceBettingStreet(state)
      expect(state.street).toBe(street)
      expect(state.seats.every((seat) => seat.streetCommitted === 0)).toBe(true)
      expect(state.pot).toBe(state.seats.reduce((sum, seat) => sum + seat.committed, 0))
      expect(legalPostflopActions(state, 'hero').some((action) => action.kind === 'check')).toBe(true)
    }
    expect(state.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)).toBe(totalChips)
  })

  it('rejects an impossible raise instead of fabricating a legal option', () => {
    const state = createBettingState([
      { id: 'hero', stack: 1, committed: 0, streetCommitted: 0 },
      { id: 'villain', stack: 9, committed: 2, streetCommitted: 2 },
    ], 'river')
    expect(legalPostflopActions(state, 'hero').map((action) => action.kind)).toEqual(['fold', 'call'])
    expect(() => applyBettingAction(state, 'hero', { kind: 'raise', amountTo: 5, amount: 5, fullRaise: true })).toThrow('Illegal betting action')
  })

  it('does not reopen raising after an incomplete all-in raise, but reopens after a full raise', () => {
    const shortRaise = createBettingState([
      { id: 'hero', stack: 15, committed: 4, streetCommitted: 4, raiseAllowed: false },
      { id: 'short', stack: 0, committed: 5, streetCommitted: 5, allIn: true },
      { id: 'unacted', stack: 15, committed: 0, streetCommitted: 0 },
    ], 'turn', 4)
    const heroChoices = legalPostflopActions(shortRaise, 'hero')
    expect(heroChoices.map((action) => action.kind)).toEqual(['fold', 'call'])
    expect(legalPostflopActions(shortRaise, 'unacted').some((action) => action.kind === 'raise')).toBe(true)

    const beforeFullBet = createBettingState([
      { id: 'hero', stack: 15, committed: 4, streetCommitted: 4, raiseAllowed: false },
      { id: 'villain', stack: 15, committed: 4, streetCommitted: 4 },
    ], 'turn', 4)
    const fullBet = legalPostflopActions(beforeFullBet, 'villain').find((action) => action.kind === 'bet')!
    const afterFullBet = applyBettingAction(beforeFullBet, 'villain', fullBet)
    expect(afterFullBet.seats.find((seat) => seat.id === 'hero')?.raiseAllowed).toBe(true)
    expect(legalPostflopActions(afterFullBet, 'hero').some((action) => action.kind === 'raise')).toBe(true)
  })

  it('returns unmatched chips after a short all-in call without changing total chips', () => {
    const state = createBettingState([
      { id: 'hero', stack: 0, committed: 20, streetCommitted: 10, allIn: true },
      { id: 'villain', stack: 0, committed: 10, streetCommitted: 10, allIn: true },
      { id: 'folded', stack: 5, committed: 5, streetCommitted: 0, folded: true },
    ], 'river')
    const before = state.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)
    const settled = refundUncalledContribution(state)
    expect(settled.seats[0].committed).toBe(10)
    expect(settled.seats[0].stack).toBe(10)
    expect(settled.pot).toBe(25)
    expect(settled.seats.reduce((sum, seat) => sum + seat.stack + seat.committed, 0)).toBe(before)
  })

  it('accepts a conserved fractional ledger and reports impossible states', () => {
    const valid = createBettingState([
      { id: 'hero', stack: 7.5, committed: 2.5, streetCommitted: 1.25 },
      { id: 'villain', stack: 8, committed: 2.5, streetCommitted: 1.25 },
    ])
    expect(validateBettingState(valid).ok).toBe(true)
    const invalid = { ...valid, pot: valid.pot + 1 }
    expect(validateBettingState(invalid).errors).toContain('pot does not equal committed contributions')
  })
})
