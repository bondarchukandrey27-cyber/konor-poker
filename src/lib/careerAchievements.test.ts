import { describe, expect, it } from 'vitest'
import { careerAchievements, mergeCareerAchievementStats, newAchievementReward } from './careerAchievements'

describe('career achievements', () => {
  it('only awards achievements supported by profile facts', () => {
    const items = careerAchievements({ hands: 50, decisions: 25, correctDecisions: 18, completedTournaments: 1, byStreet: { flop: { decisions: 10, correctDecisions: 10 } } })
    expect(items.find((item) => item.id === 'first-50')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'quality-streak')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'street-flop')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'street-turn')?.earned).toBe(false)
  })

  it('localizes achievement descriptions without changing progress facts', () => {
    const stats = { hands: 1, decisions: 0, correctDecisions: 0 }
    const ua = careerAchievements(stats, 'ua')
    const en = careerAchievements(stats, 'en')
    expect(ua.find((item) => item.id === 'first-hand')?.description).toBe('Завершіть першу збережену роздачу.')
    expect(en.find((item) => item.id === 'first-hand')?.description).toBe('Complete your first recorded hand.')
    expect(ua.map((item) => item.id)).toEqual(en.map((item) => item.id))
    expect(ua.map((item) => item.progress)).toEqual(en.map((item) => item.progress))
  })

  it('awards each evidence-based achievement only once', () => {
    const stats = { hands: 1, decisions: 0, correctDecisions: 0 }
    expect(newAchievementReward(stats)).toEqual({ xp: 10, ids: ['first-hand'] })
    expect(newAchievementReward(stats, ['first-hand'])).toEqual({ xp: 0, ids: [] })
  })

  it('accumulates verified facts across tournament cycles', () => {
    const first = { hands: 30, decisions: 30, correctDecisions: 24, completedTournaments: 1, byStreet: { flop: { decisions: 5, correctDecisions: 4 } } }
    const second = { hands: 25, decisions: 25, correctDecisions: 18, completedTournaments: 1, byStreet: { flop: { decisions: 5, correctDecisions: 5 } } }
    const total = mergeCareerAchievementStats(first, second)
    expect(total.hands).toBe(55)
    expect(total.byStreet?.flop).toEqual({ decisions: 10, correctDecisions: 9 })
    expect(newAchievementReward(total).ids).toContain('first-50')
  })
})
