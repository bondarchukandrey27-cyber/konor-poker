import { describe, expect, it } from 'vitest'
import { analyzeAdaptivePreflop, planImproved, recordAdaptiveEvent, unseenCorrectiveSituationIds, type AdaptivePreflopEvent, type AdaptivePreflopProgress } from './adaptivePreflop'
import type { PreflopTrainingSituation } from './preflopTraining'

const situations = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, scenario: 'open', hero: 'UTG', hand: `A${i % 9 + 2}o`, actionWeights: { raise: 0.5, call: 0, fold: 0.5 } } as unknown as PreflopTrainingSituation))
const event = (i: number, frequency: number): AdaptivePreflopEvent => ({ situationId: `old${i}`, scenario: 'open', position: 'UTG', hand: `A${i % 9 + 2}o`, action: 'raise', frequency, exact: true })

describe('adaptive preflop cycle', () => {
  it('waits for 12 decisions and counts opportunities before creating a plan', () => {
    expect(analyzeAdaptivePreflop(Array.from({ length: 11 }, (_, i) => event(i, 0)), situations)).toBeNull()
    const plan = analyzeAdaptivePreflop(Array.from({ length: 12 }, (_, i) => event(i, i < 5 ? 0 : 1)), situations, 123)
    expect(plan?.opportunities).toBe(12)
    expect(plan?.errors).toBe(5)
    expect(plan?.similarSituationIds.length).toBeGreaterThanOrEqual(2)
  })

  it('persists events and detects improvement after corrective practice', () => {
    let progress: AdaptivePreflopProgress = { events: [], completedPlans: [] }
    for (let i = 0; i < 12; i++) progress = recordAdaptiveEvent(progress, event(i, i < 5 ? 0 : 1), situations, i)
    expect(progress.plan).toBeTruthy()
    const plan = progress.plan!
    const improved = Array.from({ length: 12 }, (_, i) => event(20 + i, 1))
    expect(planImproved(plan, improved)).toBe(true)
  })

  it('chooses corrective situations near the observed continuation frequency', () => {
    const candidates = [
      { id: 'close', scenario: 'open', hero: 'BTN', actionWeights: { raise: 0.8, call: 0, fold: 0.2 } },
      { id: 'far', scenario: 'open', hero: 'BTN', actionWeights: { raise: 0.1, call: 0, fold: 0.9 } },
    ] as unknown as PreflopTrainingSituation[]
    const events = Array.from({ length: 12 }, (_, index) => ({ situationId: `seen-${index}`, scenario: 'open', position: 'BTN', hand: '54s', action: 'fold' as const, frequency: index < 5 ? 0 : 0.8, exact: true }))
    const plan = analyzeAdaptivePreflop(events, candidates, 123)
    expect(plan?.similarSituationIds[0]).toBe('close')
  })

  it('does not count approximate events when measuring improvement', () => {
    const plan = { patternKey: 'open:UTG' } as import('./adaptivePreflop').AdaptivePreflopPlan
    const approximate = Array.from({ length: 12 }, (_, i) => ({ ...event(i, 1), scenario: 'open', position: 'UTG', exact: false }))
    expect(planImproved(plan, approximate)).toBe(false)
  })

  it('replaces already-dealt corrective IDs with fresh same-pattern situations', () => {
    const candidates = [
      { id: 'a', scenario: 'open', hero: 'BTN', hand: 'A5s', actionWeights: { raise: 1, call: 0, fold: 0 } },
      { id: 'b', scenario: 'open', hero: 'BTN', hand: 'K9s', actionWeights: { raise: 0.5, call: 0, fold: 0.5 } },
      { id: 'c', scenario: 'open', hero: 'BTN', hand: 'Q8s', actionWeights: { raise: 0, call: 0, fold: 1 } },
      { id: 'd', scenario: 'vs-raise', hero: 'BB', hand: 'A2s', actionWeights: { raise: 0, call: 0.5, fold: 0.5 } },
    ] as unknown as PreflopTrainingSituation[]
    const plan = { patternKey: 'open:BTN', message: '', samples: 6, opportunities: 6, errors: 3, similarSituationIds: ['a'], focusHands: ['A5s'], createdAt: 0 }
    expect(unseenCorrectiveSituationIds(plan, candidates, new Set(['a']))).toEqual(['b', 'c'])
    expect(unseenCorrectiveSituationIds(plan, candidates, new Set(['a', 'b', 'c']))).toEqual([])
  })
})
