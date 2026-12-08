import { describe, expect, it } from 'vitest'
import { challengesFor } from './trainingChallenges'

describe('training challenges', () => {
  it('is deterministic and uses verified decision counts', () => {
    const stats = { decisions: 5, correctDecisions: 3, byStreet: { turn: { decisions: 2, correctDecisions: 0 }, flop: { decisions: 3, correctDecisions: 3 } } }
    const a = challengesFor(new Date('2026-12-07T00:00:00Z'), stats, 'novice')
    const b = challengesFor(new Date('2026-12-07T00:00:00Z'), stats, 'novice')
    expect(a).toEqual(b)
    expect(a[0].completed).toBe(true)
    expect(a[1].progress).toBe(3)
    expect(a[2].title).toBe('Focus: turn')
  })

  it('localizes every challenge without changing progress', () => {
    const stats = { decisions: 3, correctDecisions: 2, byStreet: { flop: { decisions: 3, correctDecisions: 2 } } }
    const ua = challengesFor(new Date('2026-12-07T00:00:00Z'), stats, 'novice', 'ua')
    expect(ua.map((challenge) => challenge.title)).toEqual(['Щоденні рішення', 'Якість тижня', 'Фокус: флоп'])
    expect(ua.map((challenge) => challenge.progress)).toEqual([3, 2, 1])
    expect(ua.every((challenge) => !/[A-Za-z]/.test(challenge.title))).toBe(true)
  })

  it('uses a distinct key for each UTC week', () => {
    const monday = challengesFor(new Date('2026-12-07T00:00:00Z'), { decisions: 0, correctDecisions: 0 }, 'novice')
    const nextMonday = challengesFor(new Date('2026-12-14T00:00:00Z'), { decisions: 0, correctDecisions: 0 }, 'novice')
    expect(monday[1].id).not.toBe(nextMonday[1].id)
  })

  it('provides a localized objective for every challenge', () => {
    const challenges = challengesFor(new Date('2026-12-07T00:00:00Z'), { decisions: 0, correctDecisions: 0 }, 'novice', 'ua')
    expect(challenges.every((challenge) => challenge.description.length > 10)).toBe(true)
    expect(challenges.map((challenge) => challenge.description)).toEqual([
      'Виконайте п’ять оцінених рішень.',
      'Наберіть двадцять правильних рішень.',
      'Перегляньте рішення на флоп; результат роздачі не враховується.',
    ])
  })
})
