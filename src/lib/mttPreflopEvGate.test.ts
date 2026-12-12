import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MttFullHandScript } from './mttFullHands'
import type { MttTerminalEv } from './mttPreflopEv'
import { resolvePricedPreflopEv, validateTerminalPreflopEv } from './mttPreflopEvGate'

const script = JSON.parse(readFileSync('public/mtt-full-hands/mtt-10-8-bb-9a1e5886f8399146.json', 'utf8')) as MttFullHandScript
const fixture = () => structuredClone(script.preflop.decisions[0])
const setup = { players: 8, rangeType: 'gto' } as const

describe('terminal preflop pricing gate', () => {
  it('accepts both priced terminal actions, even a zero-frequency alternative', () => {
    const d = fixture()
    const ev = resolvePricedPreflopEv(script, d.state, setup, {}, d, null)
    expect(ev?.actions).toEqual(['call', 'fold'])
    expect(ev?.action_evs.every(Number.isFinite)).toBe(true)
    expect(ev?.frequencies).toContain(0)
  })

  it('rejects missing, chart-only, wrong-range and wrong-table results', () => {
    const d = fixture()
    expect(resolvePricedPreflopEv(null, d.state, setup, {}, d, null)).toBeUndefined()
    expect(resolvePricedPreflopEv(script, d.state, setup, {}, { ...d, strategyAvailable: false }, null)).toBeUndefined()
    expect(resolvePricedPreflopEv(script, d.state, { ...setup, rangeType: 'pto' }, {}, d, null)).toBeUndefined()
    expect(resolvePricedPreflopEv(script, d.state, { ...setup, players: 6 }, {}, d, null)).toBeUndefined()
    expect(validateTerminalPreflopEv(null, d.state, setup)).toBeUndefined()
  })

  it('rejects invalid or incomplete EV rows before rendering or scoring', () => {
    const d = fixture()
    const ev = d.ev!
    const invalid: Partial<MttTerminalEv>[] = [
      { actions: ['call', 'call'] }, { actions: ['call'] },
      { action_evs: [NaN, 0] }, { action_evs: [ev.action_evs[0]] },
      { action_evs: [ev.action_evs[0] + 1, 0] }, { frequencies: [1, 1] },
      { pot: ev.pot + 1 }, { node_key: '' }, { best_ev: ev.best_ev + 1 },
      { action_ev_losses: [0] },
    ]
    for (const patch of invalid) {
      expect(validateTerminalPreflopEv({ ...ev, ...patch }, d.state, setup)).toBeUndefined()
    }
  })

  it('rejects a continuation or multiway node even if archived rows exist', () => {
    const d = fixture()
    const nonterminal = structuredClone(d.state)
    nonterminal.seats.find(s => s.allIn)!.allIn = false
    expect(validateTerminalPreflopEv(d.ev, nonterminal, setup)).toBeUndefined()
    const multiway = structuredClone(d.state)
    multiway.seats.find(s => s.folded)!.folded = false
    expect(validateTerminalPreflopEv(d.ev, multiway, setup)).toBeUndefined()
  })
})
