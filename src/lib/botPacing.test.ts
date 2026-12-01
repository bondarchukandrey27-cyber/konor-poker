import { describe, expect, it, vi } from 'vitest'
import { botDelayMs, readBotSpeed, saveBotSpeed } from './botPacing'

describe('bot pacing', () => {
  it('waits two seconds for every normal action and keeps fast/skip settings', () => {
    vi.useFakeTimers()
    const actions: number[] = []
    for (let index = 0; index < 3; index++) setTimeout(() => actions.push(index), botDelayMs('normal') * (index + 1))
    vi.advanceTimersByTime(1999)
    expect(actions).toEqual([])
    vi.advanceTimersByTime(1)
    expect(actions).toEqual([0])
    vi.advanceTimersByTime(4000)
    expect(actions).toEqual([0, 1, 2])
    expect(botDelayMs('fast')).toBe(0)
    expect(botDelayMs('skip')).toBe(0)
    vi.useRealTimers()
  })

  it('cancels pending actions and restores the selected speed from storage', () => {
    vi.useFakeTimers()
    const action = vi.fn()
    const timer = setTimeout(action, botDelayMs('normal'))
    clearTimeout(timer)
    vi.runAllTimers()
    expect(action).not.toHaveBeenCalled()
    vi.useRealTimers()
    const map = new Map<string, string>()
    const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value) } }
    expect(readBotSpeed(storage)).toBe('normal')
    saveBotSpeed(storage, 'fast')
    expect(readBotSpeed(storage)).toBe('fast')
  })
})
