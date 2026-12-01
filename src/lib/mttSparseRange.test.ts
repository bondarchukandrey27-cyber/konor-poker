import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { collectSparsePostflopRanges } from './mttSparseRange'
import type { MttFullHandScript } from './mttFullHands'

function hand(id: string, combo: string): MttFullHandScript {
  return {
    version: 1, id, format: 'mtt', rangeType: 'gto', stack: 20, players: 6, hero: 'BTN', villain: 'BB',
    heroCards: ['Kh', '7h'], villainCards: ['Js', '5c'], board: ['4h', '5s', 'Qs'],
    preflop: { decisions: [], completed: { seats: [], actionHistory: [{ action: 'raise' } as never] } as never },
    postflop: { allInPreflop: false, solver: null, events: [
      { type: 'decision', solver_node_id: 'same-config:root', street: 'flop', board: ['4h', '5s', 'Qs'], pot: 5.5, stacks: [18, 18], player: 0, combo, actions: [{ kind: 'check', amount_to: null }, { kind: 'bet', amount_to: 2.75 }], frequencies: [0.5, 0.5], expected: 0, selected: 1 },
      { type: 'deal', street: 'turn', card: 'Qd', board: ['4h', '5s', 'Qs'] },
      { type: 'decision', solver_node_id: 'same-config:turn', street: 'turn', board: ['4h', '5s', 'Qs', 'Qd'], pot: 11, stacks: [15.25, 18], player: 0, combo, actions: [{ kind: 'check', amount_to: null }], frequencies: [1], expected: 0, selected: 0 },
    ] },
  }
}

describe('sparse MTT postflop strategy', () => {
  it('keeps only recorded combos and groups by street, board, actor, pot and action line', () => {
    const nodes = collectSparsePostflopRanges([hand('one', 'Js5c'), hand('two', 'Js5c')])
    expect(nodes).toHaveLength(2)
    expect(nodes[0]).toMatchObject({ street: 'flop', board: ['4h', '5s', 'Qs'], position: 'BB', potType: 'single-raised', pot: 5.5 })
    expect(nodes[1]).toMatchObject({ street: 'turn', board: ['4h', '5s', 'Qs', 'Qd'], line: ['bet:2.75', 'Qd'], samples: [{ combo: 'Js5c' }, { combo: 'Js5c' }] })
  })

  it('never merges identical visible spots from different solver ranges', () => {
    const first = hand('one', 'Js5c')
    const second = hand('two', 'Js5c')
    for (const event of second.postflop.events) if (event.type === 'decision') event.solver_node_id = 'different-config:' + event.street
    expect(collectSparsePostflopRanges([first, second])).toHaveLength(4)
  })

  it('does not derive strategy nodes from preflop all-in hands', () => {
    const item = hand('allin', 'Js5c')
    item.postflop.allInPreflop = true
    expect(collectSparsePostflopRanges([item])).toEqual([])
  })

  it('reads actual archived flop, turn and river strategies without filling unobserved hands', () => {
    const directory = path.resolve(process.cwd(), 'public', 'mtt-full-hands')
    const index = JSON.parse(readFileSync(path.join(directory, 'index.json'), 'utf8')) as { hands: { id: string; allInPreflop: boolean }[] }
    const entry = index.hands.find((item) => !item.allInPreflop)
    expect(entry).toBeTruthy()
    const archived = JSON.parse(readFileSync(path.join(directory, `${entry!.id}.json`), 'utf8')) as MttFullHandScript
    const nodes = collectSparsePostflopRanges([archived])
    expect(new Set(nodes.map((item) => item.street))).toEqual(new Set(['flop', 'turn', 'river']))
    expect(nodes.every((item) => item.samples.length > 0)).toBe(true)
    expect(nodes.every((item) => item.samples.every((sample) => Math.abs(sample.frequencies.reduce((sum, value) => sum + value, 0) - 1) < 0.002))).toBe(true)
  })
})
