import { describe, expect, it } from 'vitest'
import { trainingEvents } from './trainingEvents'

describe('thematic training events', () => {
  it('activates exactly one deterministic weekly event', () => {
    expect(trainingEvents(new Date('2026-12-08')).filter((event) => event.active)).toHaveLength(1)
  })
})
