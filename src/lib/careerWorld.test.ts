import { describe, expect, it } from 'vitest'
import { careerWorld } from './careerWorld'

describe('career world', () => {
  it('unlocks locations only with verified XP and tournaments', () => {
    expect(careerWorld(500, 0).find((location) => location.id === 'local-club')?.unlocked).toBe(false)
    expect(careerWorld(500, 1).find((location) => location.id === 'local-club')?.unlocked).toBe(true)
    expect(careerWorld(4000, 10).find((location) => location.id === 'world-series')?.unlocked).toBe(true)
  })
})
