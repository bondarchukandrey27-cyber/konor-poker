import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { choosePrimaryPostflopAction } from './postflopActionChoices'

describe('primary postflop actions', () => {
  it('uses only exact actions from the current solver node', () => {
    const actions = [{ kind: 'fold' }, { kind: 'call' }, { kind: 'raise' }, { kind: 'raise' }]
    const frequencies = [0.1, 0.2, 0.3, 0.4]
    expect(choosePrimaryPostflopAction(actions, frequencies, [0, 1, 2, 3], 'fold')).toBe(0)
    expect(choosePrimaryPostflopAction(actions, frequencies, [0, 1, 2, 3], 'check-call')).toBe(1)
    expect(choosePrimaryPostflopAction(actions, frequencies, [0, 1, 2, 3], 'bet-raise')).toBe(3)
  })

  it('uses the most frequent aggressive size when EV is unavailable', () => {
    const actions = [{ kind: 'check' }, { kind: 'bet' }, { kind: 'bet' }, { kind: 'all-in' }]
    const frequencies = [0.8, 0.05, 0.10, 0.05]
    expect(choosePrimaryPostflopAction(actions, frequencies, undefined, 'bet-raise')).toBe(2)
    expect(choosePrimaryPostflopAction(actions, frequencies, undefined, 'fold')).toBeNull()
  })

  it('uses exact EV to choose a size when all aggressive frequencies are zero', () => {
    const actions = [{ kind: 'check' }, { kind: 'bet' }, { kind: 'bet' }]
    expect(choosePrimaryPostflopAction(actions, [1, 0, 0], [1.2, 0.7, 0.9], 'bet-raise')).toBe(2)
    expect(choosePrimaryPostflopAction(actions, [0.5, 0.5, 0], [1.2, 0.7, 9], 'bet-raise')).toBe(1)
    expect(choosePrimaryPostflopAction(actions, [1, 0, 0], undefined, 'bet-raise')).toBeNull()
    expect(choosePrimaryPostflopAction(actions, [1, 0, 0], [1.2, Number.NaN, 0.9], 'bet-raise')).toBeNull()
  })

  it('does not invent a size from invalid strategy data', () => {
    const actions = [{ kind: 'check' }, { kind: 'bet' }, { kind: 'bet' }]
    expect(choosePrimaryPostflopAction(actions, [0.8, 0.2], undefined, 'bet-raise')).toBeNull()
    expect(choosePrimaryPostflopAction(actions, [0.8, 0.1, 0.1], [0, 1, 2], 'bet-raise')).toBe(2)
  })

  it('keeps the exact action and EV index on real flop, turn and mixed river nodes', () => {
    const order = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
    const cases = [
      { id: 'mtt-20-6-hj-46eedbc16033748f', street: 'flop', choice: 'check-call' as const, count: 2 },
      { id: 'mtt-20-6-hj-46eedbc16033748f', street: 'turn', choice: 'bet-raise' as const, count: 2 },
      { id: 'mtt-20-6-lj-ff0ed4ad59b917c9', street: 'river', choice: 'bet-raise' as const, count: 3 },
    ]
    for (const item of cases) {
      const folder = path.join(process.cwd(), 'public', 'mtt-full-hands')
      const hand = JSON.parse(readFileSync(path.join(folder, item.id + '.json'), 'utf8'))
      const hero = order.indexOf(hand.hero) < order.indexOf(hand.villain) ? 0 : 1
      const decision = hand.postflop.events.find((event: { type: string; street: string; player: number; actions: unknown[] }) =>
        event.type === 'decision' && event.street === item.street && event.player === hero && event.actions.length === item.count)
      expect(decision, item.street).toBeDefined()
      const selected = choosePrimaryPostflopAction(decision.actions, decision.frequencies, decision.action_evs, item.choice)
      expect(selected, item.street).not.toBeNull()
      expect(decision.action_evs[selected!], item.street).toBeTypeOf('number')
      expect(decision.actions[selected!].kind, item.street).toMatch(/^(call|bet|raise|allin)$/)
      if (item.street === 'river') expect(decision.action_evs[selected!]).toBeGreaterThan(decision.action_evs[2])
    }
  })
})
