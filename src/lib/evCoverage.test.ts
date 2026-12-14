import { describe, expect, it } from 'vitest'
import { assertCompleteEvCoverage, assertEvProvenance } from './continuationEv'

describe('continuation EV coverage guard', () => {
  const legal = [{ kind: 'fold' }, { kind: 'call' }] as const
  const terms = [
    { action: legal[0], evBb: 0, standardErrorBb: 0 },
    { action: legal[1], evBb: 1.25, standardErrorBb: 0.1 },
  ] as const

  it('accepts one finite estimate for every legal action in order', () => {
    expect(assertCompleteEvCoverage(legal, terms)).toHaveLength(2)
  })

  it('rejects dropped, reordered, or non-finite alternatives', () => {
    expect(() => assertCompleteEvCoverage(legal, terms.slice(0, 1))).toThrow('coverage')
    expect(() => assertCompleteEvCoverage(legal, [terms[1], terms[0]])).toThrow('coverage')
    expect(() => assertCompleteEvCoverage(legal, [terms[0], { ...terms[1], evBb: Number.NaN }])).toThrow('coverage')
  })

  it('requires an explicit exact, solver, or model provenance', () => {
    const withProvenance = terms.map(term => ({ ...term, method: 'model', calculation: 'monte-carlo' }))
    expect(assertEvProvenance(withProvenance)).toHaveLength(2)
    expect(() => assertEvProvenance([{ ...withProvenance[0], method: 'gto' }])).toThrow('provenance')
  })
})
