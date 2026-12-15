import { describe, expect, it } from 'vitest'
import { readTrainingEventProgress, trainingEvents, trainingWeekKey } from './trainingEvents'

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

  it('migrates legacy epoch-week progress without resetting it', () => {
    const date = new Date('2026-12-08T12:00:00Z')
    const legacyWeek = Math.floor(date.getTime() / (7 * 24 * 60 * 60 * 1000))
    const values = new Map<string, string>([[`sharky-event-progress-v1:bb-defense:${legacyWeek}`, '4']])
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) }
    const progress = readTrainingEventProgress(storage, 'bb-defense', date, 8)
    expect(progress).toBe(4)
    expect([...values.keys()].some((key) => key.endsWith('2026-12-07'))).toBe(true)
  })
})
