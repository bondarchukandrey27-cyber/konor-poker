import { describe, expect, it } from 'vitest'
import { trainingEvents, trainingWeekKey } from './trainingEvents'

describe('thematic training events', () => {
  it('activates exactly one deterministic weekly event', () => {
    expect(trainingEvents(new Date('2026-12-08')).filter((event) => event.active)).toHaveLength(1)
  })

  it('uses a stable Monday-based UTC week key', () => {
    expect(trainingWeekKey(new Date('2026-12-13T23:59:00Z'))).toBe('2026-12-07')
    expect(trainingWeekKey(new Date('2026-12-14T00:00:00Z'))).toBe('2026-12-14')
  })

  it('rotates only at the Monday boundary', () => {
    const sunday = trainingEvents(new Date('2026-12-13T23:59:00Z'))
    const monday = trainingEvents(new Date('2026-12-14T00:00:00Z'))
    expect(sunday.find((event) => event.active)?.id).not.toBe(monday.find((event) => event.active)?.id)
  })
})
