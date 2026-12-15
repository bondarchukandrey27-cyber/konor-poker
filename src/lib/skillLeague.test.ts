import { describe, expect, it } from 'vitest'
import { leagueDivision, leagueLabel } from './skillLeague'

describe('skill league', () => {
  it('keeps low-confidence players in training league', () => {
    expect(leagueDivision({ score: 2500, tier: 'elite', confidence: 'low' })).toBe('training')
    expect(leagueLabel('regional', 'ua')).toBe('Регіональна ліга')
  })
})
