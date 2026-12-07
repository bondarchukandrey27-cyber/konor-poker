import { describe, expect, it } from 'vitest'
import { careerAchievements } from './careerAchievements'

describe('career achievements', () => {
  it('only awards achievements supported by profile facts', () => {
    const items = careerAchievements({ hands: 50, decisions: 25, correctDecisions: 18, completedTournaments: 1, byStreet: { flop: { decisions: 10, correctDecisions: 10 } } })
    expect(items.find((item) => item.id === 'first-50')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'quality-streak')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'street-flop')?.earned).toBe(true)
    expect(items.find((item) => item.id === 'street-turn')?.earned).toBe(false)
  })
})
