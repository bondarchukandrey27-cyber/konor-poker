import { describe, expect, it } from 'vitest'
import { bossActionWeights, bossIdForTrainingMode, bossOpponents } from './bossOpponents'

describe('boss opponents', () => {
  it('keeps bosses locked until both career conditions are met', () => {
    expect(bossOpponents(2200, 4).find((boss) => boss.id === 'pressure-engine')?.unlocked).toBe(false)
    expect(bossOpponents(2200, 5).find((boss) => boss.id === 'pressure-engine')?.unlocked).toBe(true)
  })
  it('changes only legal baseline weights and keeps them normalized', () => {
    const weights = bossActionWeights('pressure-engine', { raise: .2, call: .3, fold: .5 }, { scenario: 'vs-raise', stack: 10 })
    expect(weights.raise).toBeGreaterThan(.2)
    expect(weights.raise + weights.call + weights.fold).toBeCloseTo(1)
    expect(weights.fold).toBeGreaterThanOrEqual(0)
  })
  it('assigns a distinct boss to each training mode', () => {
    expect(bossIdForTrainingMode('academy')).toBe('range-architect')
    expect(bossIdForTrainingMode('career')).toBe('final-table-fox')
    expect(bossIdForTrainingMode('exam')).toBe('pressure-engine')
  })
})
