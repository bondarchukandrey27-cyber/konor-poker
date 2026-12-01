import { describe, expect, it } from 'vitest'
import { nextMttFullHandSolverStep } from './mttFullHands'

describe('precomputed MTT solver lines', () => {
  it('skips the opponent decision and exposes the next hero decision', () => {
    const events = [
      {
        type: 'decision' as const,
        street: 'flop',
        board: ['Qs', 'Jh', '2h'],
        pot: 5,
        stacks: [10, 10] as [number, number],
        player: 1 as const,
        combo: 'AsAc',
        actions: [{ kind: 'check' as const, amount_to: null }],
        frequencies: [1],
        expected: 0,
        selected: 0,
      },
      { type: 'deal' as const, street: 'turn', card: '3c', board: ['Qs', 'Jh', '2h', '3c'] },
      {
        type: 'decision' as const,
        street: 'turn',
        board: ['Qs', 'Jh', '2h', '3c'],
        pot: 7,
        stacks: [9, 9] as [number, number],
        player: 0 as const,
        combo: 'KsKc',
        actions: [{ kind: 'check' as const, amount_to: null }],
        frequencies: [1],
        expected: 0,
        selected: 0,
      },
    ]

    const result = nextMttFullHandSolverStep(events, 0, 0)
    expect(result.step.decision).toMatchObject({ street: 'turn', board: ['Qs', 'Jh', '2h', '3c'], pot: 7 })
    expect(result.step.events).toHaveLength(2)
    expect(result.nextIndex).toBe(3)
  })

  it('returns a terminal event when the recorded line finishes before another hero decision', () => {
    const result = nextMttFullHandSolverStep([
      { type: 'terminal', result: { kind: 'showdown', pot: 8 } },
    ], 0, 0)
    expect(result.step.terminal).toEqual({ kind: 'showdown', pot: 8 })
    expect(result.nextIndex).toBe(1)
  })
})
