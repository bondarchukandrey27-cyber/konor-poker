import { describe, expect, it, vi } from 'vitest'
import { loadTerminalRows } from './syntheticPushFold'
import { readFileSync } from 'node:fs'
import { pickUnseenSyntheticPushFold, validateSyntheticPushFoldBatch } from './syntheticPushFold'

describe('synthetic push/fold package gate', () => {
  it('deals every approved row once and rejects a modified payout or archived package', async () => {
    const raw = readFileSync('public/terminal-bb-v2.json', 'utf8')
    const data = JSON.parse(raw)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    try {
      fetchMock.mockResolvedValueOnce(new Response(raw))
      const rows = await loadTerminalRows()
      expect(fetchMock).toHaveBeenCalledWith('/terminal-bb-v2.json')
      expect(rows.map(row => JSON.stringify(row)).sort()).toEqual(
        data.rows.map((row: unknown) => JSON.stringify(row)).sort())
      data.rows[0].callEv += 1
      for (const content of [JSON.stringify(data), readFileSync('docs/rejected-push-fold-5000.json', 'utf8')]) {
        fetchMock.mockResolvedValueOnce(new Response(content))
        await expect(loadTerminalRows()).rejects.toThrow('Unverified')
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })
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
  it('balances BB ante, blind, shove, refund and fold baseline on every terminal deal', () => {
    const { rows } = JSON.parse(readFileSync('public/terminal-bb-v2.json', 'utf8'))
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const deadBlind = row.villain === 'SB' ? 0 : 0.5
      expect(row.call).toBe(row.stack - 2)
      expect(row.returned).toBe(1)
      expect(row.pot).toBe(row.stack + 2 + deadBlind)
      expect(row.finalPot).toBe(2 * row.stack - 1 + deadBlind)
      expect(row.foldEv).toBe(0)
      const win = row.stack + 1 + deadBlind
      expect(row.callEv).toBeCloseTo(row.equity * win - (1 - row.equity) * row.call, 10)
    }
  })
})
