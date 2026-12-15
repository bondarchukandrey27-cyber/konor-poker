import { describe, expect, it } from 'vitest'
import { computeProfileStats } from './profileStats'

describe('profile statistics', () => {
  it('keeps model losses and verified EV decisions in separate counters', () => {
    const saved = { grade: 'wrong', street: 'turn', action_evs: [2, 1], selected_action: 1,
      decision_pot_bb: 4, action_frequencies: [1, 0], ev_loss_bb: 1 }
    const stats = computeProfileStats([{ is_correct: false, hero_position: 'BB', actions: [
      { ...saved, rating_version: 'action-ev-v1', ev_source: 'preflop-full-hand-model' },
      { ...saved, rating_version: 'model-ev-v1', ev_source: 'postflop-continuation-model' },
      { ...saved, rating_version: 'action-ev-v1', ev_source: 'rust-dcfr-average' },
    ] }])
    expect(stats).toMatchObject({ verifiedEvDecisions: 1, evLossBb: 1, modelEvDecisions: 2, modelEvLossBb: 2 })
  })
  it('counts only saved, graded hero decisions and groups real hand history', () => {
    const stats = computeProfileStats([
      {
        is_correct: true, hero_position: 'BTN',
        actions: [
          { position: 'BTN', street: 'flop', grade: 'correct' },
          { position: 'BB', street: 'flop', grade: 'wrong' },
          { position: 'BTN', street: 'turn', grade: 'partial' },
        ],
      },
      { is_correct: false, hero_position: 'BB', actions: [{ position: 'BB', grade: 'wrong' }] },
      { is_correct: null, hero_position: 'BTN', actions: [] },
    ])
    expect(stats.hands).toBe(3)
    expect(stats.gradedHands).toBe(2)
    expect(stats.correctHands).toBe(1)
    expect(stats.decisions).toBe(3)
    expect(stats.correctDecisions).toBe(1)
    expect(stats.partialDecisions).toBe(1)
    expect(stats.accuracy).toBeCloseTo(1 / 3)
    expect(stats.byPosition.BTN.hands).toBe(2)
    expect(stats.byStreet.flop.decisions).toBe(1)
    expect(stats.byStreet.turn.partialDecisions).toBe(1)
    expect(stats.byStreet.preflop.decisions).toBe(1)
  })

  it('keeps low-volume players developing and derives style from saved actions only', () => {
    const rows = Array.from({ length: 120 }, (_, i) => ({
      is_correct: true,
      hero_position: 'BTN',
      actions: [{ position: 'BTN', grade: 'correct', selected: i % 3 === 0 ? 'Raise to 2.5 BB' : i % 3 === 1 ? 'Call' : 'Fold' }],
    }))
    const stats = computeProfileStats(rows)
    expect(stats.archetype.name).not.toBe('developing')
    expect(stats.actionCounts.raise).toBe(40)
    expect(stats.actionCounts.call).toBe(40)
    expect(stats.actionCounts.fold).toBe(40)
    expect(computeProfileStats(rows.slice(0, 20)).archetype.name).toBe('developing')
  })

  it('counts only explicitly versioned new strategy ratings, never retroactively labels legacy rows', () => {
    const stats = computeProfileStats([{ is_correct: false, hero_position: 'BTN', actions: [
      { position: 'BTN', grade: 'wrong', selected: 'Fold' },
      { position: 'BTN', grade: 'correct', selected: 'Call', rating_version: 'strategy-frequency-v1', strategy_frequency: 0.44 },
      { position: 'BTN', grade: 'partial', selected: 'Raise', rating_version: 'strategy-frequency-v1', strategy_frequency: 0.1 },
    ] }])
    expect(stats.ratedDecisions).toBe(2)
    expect(stats.ratingCounts).toEqual({ green: 1, yellow: 1, red: 0 })
    expect(stats.creatureCounts.dolphin).toBe(1)
    expect(stats.creatureCounts.octopus).toBe(1)
    expect(stats.creatureCounts.fish).toBe(0)
  })

  it('tracks daily and weekly challenge progress from hand timestamps', () => {
    const now = new Date()
    const today = now.toISOString()
    const old = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString()
    const stats = computeProfileStats([
      { created_at: today, is_correct: true, hero_position: 'BTN', actions: [{ grade: 'correct', street: 'preflop' }] },
      { created_at: today, is_correct: false, hero_position: 'CO', actions: [{ grade: 'wrong', street: 'flop' }] },
      { created_at: old, is_correct: true, hero_position: 'BB', actions: [{ grade: 'correct', street: 'turn' }] },
    ])
    expect(stats.dailyDecisions).toBe(2)
    expect(stats.weeklyCorrectDecisions).toBeGreaterThanOrEqual(1)
  })

  it('uses Monday as the UTC week boundary, matching challenge keys', () => {
    const now = new Date()
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7), 1)).toISOString()
    const sundayBefore = new Date(new Date(monday).getTime() - 24 * 60 * 60 * 1000).toISOString()
    const stats = computeProfileStats([
      { created_at: monday, is_correct: true, hero_position: 'BTN', actions: [{ grade: 'correct' }] },
      { created_at: sundayBefore, is_correct: true, hero_position: 'BTN', actions: [{ grade: 'correct' }] },
    ])
    expect(stats.weeklyCorrectDecisions).toBe(1)
  })
})
