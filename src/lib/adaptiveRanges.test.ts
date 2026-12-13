import { describe, expect, it, beforeEach } from 'vitest'
import { resolveActions } from './range'
import { adaptPreflopRange, adaptiveRangeCacheSize, adaptiveRangeExplanation, clearAdaptiveRangeCache } from './adaptiveRanges'
import { createOpponentPool } from './intelligentOpponents'
describe('adaptive ranges', () => {
  const base = resolveActions({ raise: 'AA,AKs:0.5', call: '22,54s:0.25' }); const profile = createOpponentPool()[0]
  beforeEach(() => clearAdaptiveRangeCache())
  it('uses the base chart with insufficient observations', () => { const s = adaptPreflopRange(base, profile, { scenario: 'three-bet', heroPosition: 'BTN', villainPosition: 'BB', stack: 20 }); expect(s.confidence).toBe('insufficient'); expect(s.adapted.get('AA')).toEqual(base.get('AA')); expect(adaptiveRangeExplanation(s)).toContain('Недостатньо') })
  it('localizes adaptive explanations for English users', () => { const s = adaptPreflopRange(base, { ...profile, stats: { ...profile.stats, observedHands: 1 } }, { scenario: 'three-bet', heroPosition: 'BTN', villainPosition: 'BB', stack: 20 }); expect(adaptiveRangeExplanation(s, 'en')).toBe('Not enough observations yet; the base range is shown.') })
  it('adapts all 169 cells only after enough opportunities and caches', () => { const p = { ...profile, stats: { ...profile.stats, observedHands: 20, threeBetOpportunities: 12, foldToThreeBet: 10, foldToThreeBetOpportunities: 12 } }; const context = { scenario: 'three-bet' as const, heroPosition: 'BTN', villainPosition: 'BB', stack: 20 }; const a = adaptPreflopRange(base, p, context); const b = adaptPreflopRange(base, p, context); expect(a.confidence).toBe('model-dependent'); expect(a.effectiveSampleSize).toBe(20); expect(a.adapted.size).toBe(169); expect(a).toBe(b); expect(adaptiveRangeCacheSize()).toBe(1); expect(a.delta.get('54s')?.raise).toBeGreaterThan(0) })
  it('keeps frequencies normalised and labels the model as approximate', () => { const p = { ...profile, stats: { ...profile.stats, observedHands: 20, callOpportunities: 10, calls: 8 } }; const s = adaptPreflopRange(base, p, { scenario: 'bb-defense', heroPosition: 'BB', villainPosition: 'BTN', stack: 20 }); for (const w of s.adapted.values()) expect(w.raise + w.call + w.fold).toBeCloseTo(1); expect(s.reason.toLowerCase()).toContain('наближена') })
})
