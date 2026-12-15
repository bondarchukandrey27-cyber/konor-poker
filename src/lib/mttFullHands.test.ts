import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { MttFullHandScript } from './mttFullHands'
import { replayRecordedMttBotAction, rewindMttHandBeforeRecordedActions } from './mttHandSim'
import { exactMttFullHandPreflopEv, followsRecordedMttAction, nextMttFullHandSolverStep, pickUnseenMttFullHandPreflopEvNode } from './mttFullHands'

describe('precomputed MTT solver lines', () => {
  it('replays a saved branch only when the hero chose its recorded action', () => {
    const events = [{ type: 'decision' as const, street: 'flop', board: ['Qs', 'Jh', '2h'], pot: 8,
      stacks: [20, 20] as [number, number], player: 0 as const, combo: 'AsAc',
      actions: [{ kind: 'check' as const, amount_to: null }, { kind: 'bet' as const, amount_to: 2.8 }],
      frequencies: [0.5, 0.5], expected: 0, selected: 0 }]
    expect(followsRecordedMttAction(events, 1, 0, 0)).toBe(true)
    expect(followsRecordedMttAction(events, 1, 0, 1)).toBe(false)
    expect(followsRecordedMttAction(events, 1, 1, 0)).toBe(false)
  })

  it('places the next hero decision on the turn after a recorded flop bet and call', () => {
    const events = [
      { type: 'decision' as const, street: 'flop', board: ['Qs', 'Jh', '2h'], pot: 8,
        stacks: [20, 20] as [number, number], player: 0 as const, combo: 'AsAc',
        actions: [{ kind: 'bet' as const, amount_to: 2.8 }], frequencies: [1], expected: 0, selected: 0 },
      { type: 'decision' as const, street: 'flop', board: ['Qs', 'Jh', '2h'], pot: 10.8,
        stacks: [17.2, 20] as [number, number], player: 1 as const, combo: 'KsKc',
        actions: [{ kind: 'call' as const, amount_to: null }], frequencies: [1], expected: 0, selected: 0 },
      { type: 'deal' as const, street: 'turn', card: '3c', board: ['Qs', 'Jh', '2h', '3c'] },
      { type: 'decision' as const, street: 'turn', board: ['Qs', 'Jh', '2h', '3c'], pot: 13.6,
        stacks: [17.2, 17.2] as [number, number], player: 0 as const, combo: 'AsAc',
        actions: [{ kind: 'check' as const, amount_to: null }], frequencies: [1], expected: 0, selected: 0 },
    ]
    const next = nextMttFullHandSolverStep(events, 1, 0)
    expect(next.step.events.map((event) => event.type)).toEqual(['decision', 'deal'])
    expect(next.step.decision?.street).toBe('turn')
    expect(next.step.decision?.pot).toBe(13.6)
  })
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

  it('reuses archived EV only for the same public decision and hero cards', () => {
    const script = JSON.parse(readFileSync('public/mtt-full-hands/mtt-10-8-bb-9a1e5886f8399146.json', 'utf8')) as MttFullHandScript
    const target = script.preflop.decisions[0]
    const exact = structuredClone(target.state)
    expect(exactMttFullHandPreflopEv(script, exact)).toEqual(target.ev)
    exact.seats[exact.toAct!].cards.reverse()
    expect(exactMttFullHandPreflopEv(script, exact)).toEqual(target.ev)

    const altered = [
      (s: typeof exact) => { s.actionHistory[0].amount += 1 },
      (s: typeof exact) => { s.actionHistory[0].action = 'call' },
      (s: typeof exact) => { s.actionHistory.pop() },
      (s: typeof exact) => { s.pot += 1 },
      (s: typeof exact) => { s.seats[0].remainingStack += 1 },
      (s: typeof exact) => { s.seats[0].folded = true },
      (s: typeof exact) => { s.seats[exact.toAct!].cards[0] = { rank: '2', suit: 'c' } },
      (s: typeof exact) => { s.ended = true },
    ]
    for (const mutate of altered) {
      const state = structuredClone(exact)
      mutate(state)
      expect(exactMttFullHandPreflopEv(script, state)).toBeUndefined()
    }
    // The evaluator must not depend on private opponent cards.
    const hidden = structuredClone(exact)
    hidden.seats[0].cards = [{ rank: '2', suit: 'c' }, { rank: '3', suit: 'd' }]
    expect(exactMttFullHandPreflopEv(script, hidden)).toEqual(target.ev)

    let replay = rewindMttHandBeforeRecordedActions(target.state)
    for (const [i, record] of target.state.actionHistory.entries()) {
      replay = replayRecordedMttBotAction(replay, record, target.state.actionHistory[i + 1]?.position ?? target.state.hero)
    }
    expect(exactMttFullHandPreflopEv(script, replay)).toEqual(target.ev)
  })

  it('selects an unseen exact node deterministically and reports archive exhaustion', () => {
    const index = {
      version: 1,
      source: 'mtt-full-hands',
      count: 2,
      policy: 'exact-terminal-only',
      nodes: [
        { handId: 'mtt-a', decisionIndex: 0, stack: 5, players: 6, hero: 'BB', scenario: 'vs-raise', evSource: 'terminal-all-in-equity', nodeKey: 'a' },
        { handId: 'mtt-b', decisionIndex: 1, stack: 10, players: 8, hero: 'BB', scenario: 'vs-raise', evSource: 'terminal-all-in-equity', nodeKey: 'b' },
      ],
    } as any
    expect(pickUnseenMttFullHandPreflopEvNode(index, new Set(), 1)?.handId).toBe('mtt-b')
    expect(pickUnseenMttFullHandPreflopEvNode(index, new Set(['mtt-b:1']), 1)?.handId).toBe('mtt-a')
    expect(pickUnseenMttFullHandPreflopEvNode(index, new Set(['mtt-a:0', 'mtt-b:1']), 0)).toBeNull()
  })
})
