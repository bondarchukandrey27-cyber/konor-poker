import { describe, expect, it } from 'vitest'
import { collectionsFor } from './collections'

describe('evidence-based collections', () => {
  it('does not unlock items without the required progress', () => {
    expect(collectionsFor({ xp: 0, hands: 0, completedTournaments: 0 }).every((item) => !item.unlocked)).toBe(true)
  })
  it('unlocks only the verified milestones', () => {
    const items = collectionsFor({ xp: 2200, hands: 1, completedTournaments: 5 })
    expect(items.every((item) => item.unlocked)).toBe(true)
  })

  it('localizes collection titles and locked descriptions without changing unlocks', () => {
    const stats = { xp: 0, hands: 0, completedTournaments: 0 }
    const ua = collectionsFor(stats, 'ua')
    const en = collectionsFor(stats, 'en')
    expect(ua[0].title).toBe('Академічний стіл')
    expect(ua[0].description).toBe('Завершіть першу роздачу.')
    expect(en[0].title).toBe('Academy felt')
    expect(ua.map((item) => item.unlocked)).toEqual(en.map((item) => item.unlocked))
  })
})
