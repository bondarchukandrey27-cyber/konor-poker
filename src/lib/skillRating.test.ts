import { describe, expect, it } from 'vitest'
import { skillRating } from './skillRating'

describe('skill rating', () => {
  it('does not call a low-sample player elite', () => {
    expect(skillRating({ xp: 0, decisions: 0, correctDecisions: 0 })).toEqual({ score: 0, tier: 'developing', confidence: 'low' })
    expect(skillRating({ xp: 5000, decisions: 10, correctDecisions: 10 }).confidence).toBe('low')
  })
})
