import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { pickUnseenSyntheticPushFold, validateSyntheticPushFoldBatch } from './syntheticPushFold'

describe('synthetic push/fold package gate', () => {
  it('accepts a priced batch with two actions', () => {
    const batch = validateSyntheticPushFoldBatch({ schemaVersion: 'sharky-synthetic-push-fold-v1', kind: 'model', situations: [{ id: 's1', hero: 'AKs', position: 'BTN', effectiveStackBb: 10, villainRange: ['aa'], actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: 1.2 }], source: 'matrix', assumptions: [] }] })
    expect(batch.situations).toHaveLength(1)
  })
  it('rejects duplicate IDs and unpriced actions', () => {
    expect(() => validateSyntheticPushFoldBatch({ schemaVersion: 'sharky-synthetic-push-fold-v1', kind: 'model', situations: [{ id: 's1', effectiveStackBb: 10, actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: Number.NaN }] }, { id: 's1', effectiveStackBb: 10, actions: [] }] })).toThrow()
  })
  it('picks an unseen synthetic situation and stops after exhaustion', () => {
    const batch = validateSyntheticPushFoldBatch({ schemaVersion: 'sharky-synthetic-push-fold-v1', kind: 'model', situations: [
      { id: 's1', hero: 'AKs', position: 'BTN', effectiveStackBb: 10, villainRange: ['aa'], actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: 1 }], source: 'matrix', assumptions: [] },
      { id: 's2', hero: 'AQs', position: 'SB', effectiveStackBb: 15, villainRange: ['kk'], actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: -1 }], source: 'matrix', assumptions: [] },
    ] })
    expect(pickUnseenSyntheticPushFold(batch, new Set(['s1']), 0)?.id).toBe('s2')
    expect(pickUnseenSyntheticPushFold(batch, new Set(['s1', 's2']))).toBeNull()
  })
  it('validates the committed 5000-row package', () => {
    const batch = validateSyntheticPushFoldBatch(JSON.parse(readFileSync('public/synthetic-push-fold-v1-5000.json', 'utf8')))
    expect(batch.situations).toHaveLength(5000)
    expect(new Set(batch.situations.map((situation) => situation.id)).size).toBe(5000)
  })
})
