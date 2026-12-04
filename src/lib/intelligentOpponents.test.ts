import { describe, expect, it } from 'vitest'
import { adaptOpponentDecision, createOpponentPool, emptyStats, observeOpponent, opponentNote, observedRate } from './intelligentOpponents'
describe('intelligent opponents', () => {
  it('creates 30 stable identities across six archetypes', () => { const pool = createOpponentPool(); expect(pool).toHaveLength(30); expect(new Set(pool.map((p) => p.id)).size).toBe(30); expect(new Set(pool.map((p) => p.archetype))).toHaveLength(6) })
  it('counts opportunities and refuses confident notes with small samples', () => { let p = { ...createOpponentPool()[0], stats: emptyStats() }; expect(opponentNote(p, 'BTN')).toContain('недостаточно'); for (let i = 0; i < 5; i++) p = observeOpponent(p, { opponentId: p.id, userId: 'u', tournamentKey: 't', position: 'BTN', action: 'raise', scenario: 'open', opportunity: true, at: i }); expect(p.stats.rfi.BTN?.actions).toBe(5); expect(observedRate(5, 5)).toBe(1); expect(opponentNote(p, 'BTN')).toContain('5 из 5') })
  it('keeps adaptation bounded and only after enough observations', () => { const p = { ...createOpponentPool()[1], stats: { ...emptyStats(), observedHands: 10, pfr: 8 } }; expect(adaptOpponentDecision(p, .5, 'open')).toBeLessThanOrEqual(1); expect(adaptOpponentDecision(p, .5, 'open')).toBeGreaterThan(0) })
})
