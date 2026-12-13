import { describe, expect, it } from 'vitest'
import { aggregatePostflopRange, aggregateSparsePostflopRange, postflopRangeWeights } from './postflopRangeData'
import { solverComboIndex, solverComboHandLabel, type SolverNode } from './solver'

describe('postflop range mapping', () => {
  it('maps exact solver actions to normalized three-way chart weights', () => {
    const weights = postflopRangeWeights({
      node: 1, line: '', street: 'flop', player: 0,
      actions: [{ kind: 'fold' }, { kind: 'check' }, { kind: 'bet', amount: 1 }],
      combos: [solverComboIndex('As', 'Kd')], strategy: [0.2, 0.3, 0.5],
    })
    expect(weights.get('AKo')).toEqual({ raise: 0.5, call: 0.3, fold: 0.2 })
  })

  it('maps exported combo ids to canonical hand classes', () => {
    expect(solverComboHandLabel(solverComboIndex('As', 'Kd'))).toBe('AKo')
    expect(solverComboHandLabel(solverComboIndex('Ah', 'Kh'))).toBe('AKs')
    expect(solverComboHandLabel(solverComboIndex('Ac', 'Ad'))).toBe('AA')
  })

  it.each(['flop', 'turn', 'river'])('aggregates real %s node frequencies by hand class', (street) => {
    const node: SolverNode = {
      node: 1, line: '', street, player: 0, actions: [{ kind: 'check' }, { kind: 'bet', amount: 2.75 }],
      combos: [solverComboIndex('As', 'Kd'), solverComboIndex('Ac', 'Kc')],
      strategy: [65535, 32768, 0, 32767],
    }
    const range = aggregatePostflopRange(node)
    expect(range.get('AKo')).toMatchObject({ combos: 1, frequencies: [1, 0] })
    expect(range.get('AKs')).toMatchObject({ combos: 1 })
  })

  it('does not invent a range for malformed or empty strategy payloads', () => {
    const node = { node: 0, line: '', street: 'flop', player: 0, actions: [{ kind: 'check' }], combos: [1], strategy: [] } as SolverNode
    expect(aggregatePostflopRange(node).size).toBe(0)
  })

  it('labels saved MTT hand observations as sparse and averages only recorded combos', () => {
    const range = aggregateSparsePostflopRange([
      { combo: 'AsKd', frequencies: [0.25, 0.75] },
      { combo: 'AsKd', frequencies: [0.75, 0.25] },
      { combo: 'AcKc', frequencies: [1, 0] },
    ])
    expect(range.get('AKo')).toMatchObject({ combos: 1, observations: 2, frequencies: [0.5, 0.5] })
    expect(range.get('AKs')).toMatchObject({ combos: 1, observations: 1, frequencies: [1, 0] })
    expect(range.has('AA')).toBe(false)
  })
})
