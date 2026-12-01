import { describe, expect, it } from 'vitest'
import { canonicalConfig, mapCard, remapEvent } from './mttEvCanonical'
import type { MttSolverEvent } from './mttSolverClient'

const config = 'board = "Qs Jh 2h"\noop_range = "AsAc:1,9h9d:0.3"\nip_range = "KsKc:0.5"\neffective_stack = 17\nstarting_pot = 5.5\nraise_cap = 0\n'
describe('EV suit canonicalization', () => {
  it('shares only suit-isomorphic configs and reversibly maps every card', () => {
    const rename = { c: 'h', d: 's', h: 'c', s: 'd' }
    const swapped = config.replace(/[2-9TJQKA][cdhs]/g, (card) => mapCard(card, rename))
    const a = canonicalConfig(config), b = canonicalConfig(swapped)
    expect(a.config).toBe(b.config)
    for (const card of ['As', 'Ac', '9h', '9d', 'Qs', 'Jh', '2h']) expect(mapCard(mapCard(card, a.mapping), a.inverseSuits)).toBe(card)
  })
  it('does not share incompatible boards, stack sizes, pots, ranges or betting trees', () => {
    for (const other of [config.replace('17', '18'), config.replace('5.5', '6.5'), config.replace(':0.3', ':0.4'), config.replace('2h', '2d'), config.replace('raise_cap = 0', 'raise_cap = 1')]) {
      expect(canonicalConfig(other).config).not.toBe(canonicalConfig(config).config)
    }
  })
  it('maps and restores complete event observations without changing strategy or EV', () => {
    const c = canonicalConfig(config)
    const events: MttSolverEvent[] = [
      { type: 'deal', street: 'turn', card: '5c', board: ['Qs', 'Jh', '2h'] },
      { type: 'decision', street: 'turn', combo: 'AsAc', board: ['Qs', 'Jh', '2h', '5c'], player: 0, pot: 5.5, stacks: [17, 17], actions: [{ kind: 'check', amount_to: null }], frequencies: [1], action_evs: [2.15], expected: 0, selected: 0 },
    ]
    expect(events.map((event) => remapEvent(remapEvent(event, c.mapping), c.inverseSuits))).toEqual(events)
  })
})
