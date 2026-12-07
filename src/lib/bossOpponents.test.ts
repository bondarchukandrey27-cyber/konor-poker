import { describe, expect, it } from 'vitest'
import { bossOpponents } from './bossOpponents'

describe('boss opponents', () => {
  it('keeps bosses locked until both career conditions are met', () => {
    expect(bossOpponents(2200, 4).find((boss) => boss.id === 'pressure-engine')?.unlocked).toBe(false)
    expect(bossOpponents(2200, 5).find((boss) => boss.id === 'pressure-engine')?.unlocked).toBe(true)
  })
})
