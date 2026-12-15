import { describe, expect, it } from 'vitest'
import { skillProgress } from './skillProgress'

describe('skill progress', () => {
  it('derives unlocks only from saved decisions', () => {
    const skills = skillProgress({ decisions: 12, correctDecisions: 9, byStreet: { preflop: { decisions: 10, correctDecisions: 8 }, flop: { decisions: 2, correctDecisions: 1 } }, byPosition: { BB: { decisions: 4, correctDecisions: 3 } } })
    expect(skills.find((s) => s.id === 'fundamentals')?.unlocked).toBe(true)
    expect(skills.find((s) => s.id === 'preflop')?.quality).toBe(80)
    expect(skills.find((s) => s.id === 'three-bet')?.unlocked).toBe(false)
  })
})
