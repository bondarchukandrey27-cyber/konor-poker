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
})
