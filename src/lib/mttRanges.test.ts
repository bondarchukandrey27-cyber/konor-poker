import { describe, expect, it } from 'vitest'
import type { RangeEntry } from '@/data/types'
import {
  chooseMttAction,
  mttActionWeights,
  mttRangeSetId,
  resolveMttRange,
} from './mttRanges'

const mttEntry: RangeEntry = {
  id: 'test-mtt-btn',
  scenario: 'open',
  rangeTypes: ['gto'],
  formats: ['mtt'],
  stacks: [40],
  hero: ['BTN'],
  range: { raise: 'AA, AKs:0.5' },
}

const cashEntry: RangeEntry = {
  id: 'test-cash-btn',
  scenario: 'open',
  rangeTypes: ['gto'],
  formats: ['cash'],
  stacks: [40],
  hero: ['BTN'],
  range: { raise: 'AA' },
}

describe('mttRanges', () => {
  it('creates correct MTT range set IDs', () => {
    expect(mttRangeSetId(40, 'gto')).toBe('MTT_40_GTO')
    expect(mttRangeSetId(100, 'pto')).toBe('MTT_100_PTO')
    expect(mttRangeSetId(10, 'gto')).toBe('MTT_10_GTO')
  })

  it('finds an exact MTT range', () => {
    const result = resolveMttRange([mttEntry], {
      stack: 40,
      rangeType: 'gto',
      scenario: 'open',
      hero: 'BTN',
    })

    expect(result).toBe(mttEntry)
  })

  it('does not use Cash ranges as fallback', () => {
    const result = resolveMttRange([cashEntry], {
      stack: 40,
      rangeType: 'gto',
      scenario: 'open',
      hero: 'BTN',
    })

    expect(result).toBeNull()
  })

  it('does not match a different stack depth', () => {
    const result = resolveMttRange([mttEntry], {
      stack: 20,
      rangeType: 'gto',
      scenario: 'open',
      hero: 'BTN',
    })

    expect(result).toBeNull()
  })

  it('does not match a different range type', () => {
    const result = resolveMttRange([mttEntry], {
      stack: 40,
      rangeType: 'pto',
      scenario: 'open',
      hero: 'BTN',
    })

    expect(result).toBeNull()
  })

  it('requires villain for scenarios that need one', () => {
    const result = resolveMttRange(
      [{ ...mttEntry, scenario: 'vs-raise' }],
      {
        stack: 40,
        rangeType: 'gto',
        scenario: 'vs-raise',
        hero: 'BTN',
      },
    )

    expect(result).toBeNull()
  })

  it('matches villain position', () => {
    const entry: RangeEntry = {
      ...mttEntry,
      scenario: 'vs-raise',
      hero: ['BB'],
      villain: ['BTN'],
    }

    const result = resolveMttRange([entry], {
      stack: 40,
      rangeType: 'gto',
      scenario: 'vs-raise',
      hero: 'BB',
      villain: 'BTN',
    })

    expect(result).toBe(entry)
  })

  it('calculates raise and fold frequencies', () => {
    const weights = mttActionWeights(mttEntry, 'AA')

    expect(weights.raise).toBe(1)
    expect(weights.call).toBe(0)
    expect(weights.fold).toBe(0)
  })

  it('calculates mixed frequencies', () => {
    const weights = mttActionWeights(mttEntry, 'AKs')

    expect(weights.raise).toBe(0.5)
    expect(weights.call).toBe(0)
    expect(weights.fold).toBe(0.5)
  })

  it('treats absent hands as folds', () => {
    const weights = mttActionWeights(mttEntry, '72o')

    expect(weights.raise).toBe(0)
    expect(weights.call).toBe(0)
    expect(weights.fold).toBe(1)
  })

  it('chooses actions according to probabilities', () => {
    const weights = { raise: 0.4, call: 0.3, fold: 0.3 }

    expect(chooseMttAction(weights, () => 0.2)).toBe('raise')
    expect(chooseMttAction(weights, () => 0.5)).toBe('call')
    expect(chooseMttAction(weights, () => 0.9)).toBe('fold')
  })

  it('rejects invalid random values', () => {
    const weights = { raise: 0.4, call: 0.3, fold: 0.3 }

    expect(() => chooseMttAction(weights, () => 1)).toThrow()
    expect(() => chooseMttAction(weights, () => -0.1)).toThrow()
  })
})