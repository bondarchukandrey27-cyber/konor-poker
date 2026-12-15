import { describe, expect, it } from 'vitest'
import { modeStackOverrides, trainingModeRules } from './trainingModes'

describe('training mode rules', () => {
  it('uses distinct tournament constraints', () => {
    expect(trainingModeRules('academy')).toMatchObject({ players: 6, stackBb: 40 })
    expect(trainingModeRules('rush')).toMatchObject({ players: 6, stackBb: 10 })
    expect(trainingModeRules('duel')).toMatchObject({ players: 2, stackBb: 25, eventId: 'aggressor' })
    expect(trainingModeRules('exam')).toMatchObject({ stackBb: 30, coachHiddenUntilEnd: true })
    expect(trainingModeRules('career').stackBb).toBeNull()
  })

  it('creates valid overrides for the engine without changing seat count', () => {
    expect(modeStackOverrides('rush', 6)).toEqual([10, 10, 10, 10, 10, 10])
    expect(modeStackOverrides('exam', 8)).toHaveLength(8)
    expect(modeStackOverrides('career', 8)).toBeUndefined()
  })
})
