import { ALL_HANDS } from './hands'
import { resolveActions, type ActionWeights } from './range'
import type { RangeEntry } from '@/data/types'
import type { PlayerCount, Position } from './positions'
import type { MttRangeType } from './mttRanges'

export const PREFLOP_ALGORITHM_VERSION = 'preflop-chart-v1'

export interface PreflopNodeContext {
  format: 'mtt'
  rangeType: MttRangeType
  stack: number
  players: PlayerCount
  hero: Position
  villain?: Position
  anteBb?: number
  potBb?: number
  actionHistory: readonly string[]
  modelId?: string
}

export interface PreflopRangeSnapshot {
  rangeId: string
  nodeKey: string
  algorithmVersion: string
  source: 'authored-range'
  confidence: 'strategy-frequency' | 'unavailable'
  weights: Map<string, ActionWeights>
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function preflopNodeKey(context: PreflopNodeContext): string {
  return `${PREFLOP_ALGORITHM_VERSION}:${stable({ ...context, actionHistory: [...context.actionHistory] })}`
}

export function validatePreflopWeights(weights: Map<string, ActionWeights>): string[] {
  const errors: string[] = []
  for (const hand of ALL_HANDS) {
    const value = weights.get(hand.label)
    if (!value) { errors.push(`missing:${hand.label}`); continue }
    const total = value.raise + value.call + value.fold
    if (![value.raise, value.call, value.fold].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) errors.push(`invalid:${hand.label}`)
    if (Math.abs(total - 1) > 1e-9) errors.push(`sum:${hand.label}`)
  }
  for (const label of weights.keys()) if (!ALL_HANDS.some((hand) => hand.label === label)) errors.push(`unknown:${label}`)
  return errors
}

const cache = new Map<string, PreflopRangeSnapshot>()

export function getPreflopRangeSnapshot(entry: RangeEntry, context: PreflopNodeContext): PreflopRangeSnapshot {
  const nodeKey = preflopNodeKey(context)
  const key = `${entry.id}:${nodeKey}`
  const existing = cache.get(key)
  if (existing) return existing
  const weights = resolveActions(entry.range)
  const errors = validatePreflopWeights(weights)
  const snapshot: PreflopRangeSnapshot = {
    rangeId: entry.id,
    nodeKey,
    algorithmVersion: PREFLOP_ALGORITHM_VERSION,
    source: 'authored-range',
    confidence: errors.length === 0 ? 'strategy-frequency' : 'unavailable',
    weights,
  }
  cache.set(key, snapshot)
  return snapshot
}

export function clearPreflopRangeCache(): void { cache.clear() }
export function preflopRangeCacheSize(): number { return cache.size }
