import { describe, expect, it } from 'vitest'
import { estimateOpponentModelEv } from './opponentModelEv'
import { createOpponentPool, opponentActionWeights } from './intelligentOpponents'

const base = { heroCards: ['As', 'Kd'] as [string, string], board: ['7c', '2d', 'Jh'], position: 'BTN', effectiveStackBb: 40, actionHistory: ['open:2.2bb'], opponentId: 'opp-01', villainRange: [{ cards: ['Qs', 'Qh'] as [string, string], weight: 1 }], simulations: 400, seed: 9 }
describe('opponent-aware Model EV', () => {
  it('is deterministic and returns every explicit alternative with uncertainty', () => {
    const alternatives = [{ action: 'fold', foldProbability: 0, foldValue: 0, winValue: 0, tieValue: 0, lossValue: 0 }, { action: 'call', foldProbability: .2, foldValue: 1, winValue: 4, tieValue: 2, lossValue: -2 }]
    const first = estimateOpponentModelEv({ ...base, alternatives }); const second = estimateOpponentModelEv({ ...base, alternatives })
    expect(first.actions).toEqual(second.actions); expect(first.actions).toHaveLength(2); expect(first.actionErrorBounds95.call).toBeGreaterThanOrEqual(0); expect(first.assumptions.join(' ')).toContain('not solver/GTO EV')
  })
  it('rejects ranges that leak a known card or duplicate a hand', () => {
    const alternatives = [{ action: 'call', foldProbability: 0, foldValue: 0, winValue: 1, tieValue: 0, lossValue: -1 }]
    expect(() => estimateOpponentModelEv({ ...base, alternatives, villainRange: [{ cards: ['As', 'Qh'], weight: 1 }] })).toThrow('conflicts')
    expect(() => estimateOpponentModelEv({ ...base, alternatives, villainRange: [{ cards: ['Qs', 'Qh'], weight: 1 }, { cards: ['Qs', 'Qh'], weight: 1 }] })).toThrow('duplicate')
    expect(() => estimateOpponentModelEv({ ...base, alternatives, villainRange: [{ cards: ['Qs', 'Qh'], weight: 1 }, { cards: ['Qh', 'Qs'], weight: 1 }] })).toThrow('duplicate')
  })
  it('allows two profiles of one archetype to produce different model inputs', () => {
    const alternatives = [{ action: 'raise', foldProbability: .1, foldValue: 0, winValue: 5, tieValue: 2.5, lossValue: -3 }]
    const loose = estimateOpponentModelEv({ ...base, alternatives, seed: 3 })
    const tight = estimateOpponentModelEv({ ...base, alternatives: [{ ...alternatives[0], foldProbability: .65 }], seed: 3 })
    expect(loose.actions[0].ev).not.toBe(tight.actions[0].ev)
  })
  it('accepts observable action weights from the existing 30-opponent model', () => {
    const profiles = createOpponentPool(); const nit = profiles.find((profile) => profile.archetype === 'Nit')!; const maniac = profiles.find((profile) => profile.archetype === 'Maniac')!
    const baseWeights = { raise: .25, call: .25, fold: .5 }; const nitWeights = opponentActionWeights(nit, baseWeights, { scenario: 'open', position: 'BTN', stack: 40 }); const maniacWeights = opponentActionWeights(maniac, baseWeights, { scenario: 'open', position: 'BTN', stack: 40 })
    const alternatives = [{ action: 'raise', foldProbability: .2, foldValue: 1, winValue: 5, tieValue: 2.5, lossValue: -3 }]
    const nitEv = estimateOpponentModelEv({ ...base, opponentId: nit.id, alternatives: [{ ...alternatives[0], foldProbability: nitWeights.fold }] }); const maniacEv = estimateOpponentModelEv({ ...base, opponentId: maniac.id, alternatives: [{ ...alternatives[0], foldProbability: maniacWeights.fold }] })
    expect(nitEv.actions[0].ev).not.toBe(maniacEv.actions[0].ev)
  })
})
