import { describe, expect, it, beforeEach } from 'vitest'
import { ALL_HANDS } from './hands'
import { clearPreflopRangeCache, getPreflopRangeSnapshot, preflopNodeKey, preflopRangeCacheSize, validatePreflopWeights } from './preflopStrategy'
import type { RangeEntry } from '@/data/types'
import type { ActionWeights } from './range'

const entry = { id: 'mtt-test', formats: ['mtt'], rangeTypes: ['gto'], scenario: 'open', hero: ['BTN'], range: { raise: 'AA,AKs:0.5', call: '22' } } as unknown as RangeEntry
const context = { format: 'mtt', rangeType: 'gto', stack: 20, players: 6, hero: 'BTN', actionHistory: [] as string[] } as const

describe('preflop strategy metadata', () => {
  beforeEach(() => clearPreflopRangeCache())

  it('builds a stable node key including all strategic inputs', () => {
    expect(preflopNodeKey(context)).toBe(preflopNodeKey({ ...context, actionHistory: [] }))
    expect(preflopNodeKey(context)).not.toBe(preflopNodeKey({ ...context, stack: 40 }))
  })

  it('validates a complete 169-cell chart and caches equivalent nodes', () => {
    const first = getPreflopRangeSnapshot(entry, context)
    const second = getPreflopRangeSnapshot(entry, { ...context, actionHistory: [] })
    expect(first).toBe(second)
    expect(first.confidence).toBe('strategy-frequency')
    expect(first.weights.size).toBe(ALL_HANDS.length)
    expect(validatePreflopWeights(first.weights)).toEqual([])
    expect(preflopRangeCacheSize()).toBe(1)
  })

  it('rejects malformed frequencies instead of silently normalising them', () => {
    const malformed = new Map<string, ActionWeights>(firstWeights())
    malformed.set('AA', { raise: 2, call: 0, fold: -1 })
    expect(validatePreflopWeights(malformed)).toContain('invalid:AA')
  })
})

function firstWeights(): Array<[string, ActionWeights]> {
  return [['AA', { raise: 1, call: 0, fold: 0 }]]
}
