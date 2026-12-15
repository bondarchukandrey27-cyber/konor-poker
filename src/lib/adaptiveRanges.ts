import { ALL_HANDS } from './hands'
import type { ActionWeights } from './range'
import { opponentEffectiveSample, type OpponentProfile } from './intelligentOpponents'

export type AdaptiveRangeMode = 'base' | 'adapted' | 'difference'
export interface AdaptiveRangeContext { scenario: 'open-vs-blinds' | 'bb-defense' | 'three-bet' | 'push-fold'; heroPosition: string; villainPosition: string; stack: number; openSizeBb?: number; blockers?: string[] }
export interface AdaptiveRangeSnapshot { version: 'adaptive-range-v1'; source: 'observations-only'; confidence: 'insufficient' | 'model-dependent'; sampleSize: number; effectiveSampleSize: number; opportunities: number; reason: string; base: Map<string, ActionWeights>; adapted: Map<string, ActionWeights>; delta: Map<string, ActionWeights>; context: AdaptiveRangeContext; opponentId: string }

const MIN_SAMPLE = 10
const MIN_OPPORTUNITIES = 8
const cache = new Map<string, AdaptiveRangeSnapshot>()
function clamp(n: number): number { return Math.max(0, Math.min(1, n)) }
function normalize(weights: ActionWeights): ActionWeights { const total = weights.raise + weights.call + weights.fold; if (total <= 0) return { raise: 0, call: 0, fold: 1 }; return { raise: weights.raise / total, call: weights.call / total, fold: weights.fold / total } }
function key(profile: OpponentProfile, context: AdaptiveRangeContext): string { return JSON.stringify({ version: 'adaptive-range-v1', id: profile.id, stats: profile.stats, context }) }

export function adaptPreflopRange(base: Map<string, ActionWeights>, profile: OpponentProfile, context: AdaptiveRangeContext): AdaptiveRangeSnapshot {
  const sampleSize = profile.stats.observedHands
  const effectiveSampleSize = opponentEffectiveSample(profile)
  const opportunities = context.scenario === 'open-vs-blinds' ? Object.values(profile.stats.rfi).reduce((sum, item) => sum + (item?.opportunities ?? 0), 0) : context.scenario === 'three-bet' ? profile.stats.threeBetOpportunities : profile.stats.callOpportunities
  const insufficient = effectiveSampleSize < MIN_SAMPLE || opportunities < MIN_OPPORTUNITIES
  const cached = cache.get(key(profile, context)); if (cached) return cached
  const adapted = new Map<string, ActionWeights>(); const delta = new Map<string, ActionWeights>()
  const observedFold = profile.stats.foldToThreeBetOpportunities ? profile.stats.foldToThreeBet / profile.stats.foldToThreeBetOpportunities : null
  const observedCall = profile.stats.callOpportunities ? profile.stats.calls / profile.stats.callOpportunities : null
  const adjustment = insufficient ? 0 : context.scenario === 'three-bet' && observedFold !== null ? (observedFold - .5) * .25 : context.scenario === 'bb-defense' && observedCall !== null ? (observedCall - .3) * .2 : 0
  for (const hand of ALL_HANDS) { const original = base.get(hand.label) ?? { raise: 0, call: 0, fold: 1 }; const next = insufficient ? { ...original } : normalize({ raise: clamp(original.raise + adjustment), call: clamp(original.call + (context.scenario === 'bb-defense' ? adjustment * .5 : 0)), fold: clamp(original.fold - adjustment * 1.5) }); adapted.set(hand.label, next); delta.set(hand.label, { raise: next.raise - original.raise, call: next.call - original.call, fold: next.fold - original.fold }) }
  const snapshot: AdaptiveRangeSnapshot = { version: 'adaptive-range-v1', source: 'observations-only', confidence: insufficient ? 'insufficient' : 'model-dependent', sampleSize, effectiveSampleSize, opportunities, reason: insufficient ? 'Недостатньо спостережень: використовується базовий діапазон.' : 'Наближена корекція за спостережуваними частотами; це не GTO-рішення.', base, adapted, delta, context, opponentId: profile.id }
  cache.set(key(profile, context), snapshot); return snapshot
}
export function clearAdaptiveRangeCache(): void { cache.clear() }
export function adaptiveRangeCacheSize(): number { return cache.size }
export function adaptiveRangeExplanation(snapshot: AdaptiveRangeSnapshot, language: 'ua' | 'en' = 'ua'): string {
  if (snapshot.confidence === 'insufficient') return language === 'en'
    ? 'Not enough observations yet; the base range is shown.'
    : snapshot.reason
  return language === 'en'
    ? `KONOR used ${snapshot.sampleSize} observed hands (${snapshot.effectiveSampleSize} effective observations) and ${snapshot.opportunities} relevant opportunities. This is a model-based educational adjustment, not an exact GTO solution.`
    : `KONOR використав ${snapshot.sampleSize} спостережень (${snapshot.effectiveSampleSize} ефективних) і ${snapshot.opportunities} релевантних можливостей. Діапазон змінено лише модельно, це не точне GTO-рішення.`
}
