import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { terminalMttPreflopEv, type PreflopEquityTable } from './mttPreflopEv'
import type { MttFullHandScript } from './mttFullHands'
import type { MttRangeSets } from './mttHandSim'

const table = JSON.parse(readFileSync('data/equity/georgelipoker-preflop-equity.json', 'utf8')) as PreflopEquityTable
const fixture = JSON.parse(readFileSync('public/mtt-full-hands/mtt-10-8-bb-9a1e5886f8399146.json', 'utf8')) as MttFullHandScript
const ranges: MttRangeSets = { 10: JSON.parse(readFileSync('public/ranges/MTT_10_GTO.json', 'utf8')) }
const setup = { players: 8, rangeType: 'gto' } as const
const input = () => structuredClone(fixture.preflop.decisions[0])

describe('terminal MTT preflop EV', () => {
  it('returns net win, split and loss for the 10 BB all-in with dead SB', () => {
    const p = input()
    for (const [cell, expected] of [
      [[1, 0, 0], 11.5], [[0, 1, 0], 1.75], [[0, 0, 1], -8],
    ] as [number[], number][]) {
      const matrix = table.data.matrix.map(row => row.map(() => cell))
      const result = terminalMttPreflopEv(p.state, setup, ranges, p, {
        ...table, data: { ...table.data, matrix },
      })
      expect(result?.action_evs).toEqual([expected, 0])
    }
  })
  it('validates every published cell, reversal symmetry, tie sharing and source', () => {
    expect(table.license).toBe('CC BY 4.0')
    expect(table.credit).toBe('George Li, georgelipoker.com')
    expect(table.data.classes.length).toBe(169)
    expect(new Set(table.data.classes).size).toBe(169)
    expect(table.data.boardsPerAssignment).toBe(1712304)
    for (let i = 0; i < 169; i++) for (let j = 0; j < 169; j++) {
      const cell = table.data.matrix[i][j]
      expect(cell.length).toBe(3)
      expect(cell.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)).toBe(true)
      expect(cell.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8)
      expect(cell[0]).toBeCloseTo(table.data.matrix[j][i][2], 8)
      expect(cell[1]).toBeCloseTo(table.data.matrix[j][i][1], 8)
      if (i === j) expect(cell[0] + cell[1] / 2).toBeCloseTo(0.5, 8)
    }
  })

  it('accounts for BB ante, sunk contributions, uncalled chips and fold baseline', () => {
    const p = input()
    const half = { ...table, data: { ...table.data, matrix: table.data.matrix.map((row) => row.map(() => [0.5, 0, 0.5])) } }
    const ev = terminalMttPreflopEv(p.state, setup, ranges, p, half)!
    expect(ev.call_cost).toBe(8)
    expect(ev.uncalled_return).toBe(1)
    expect(ev.showdown_pot).toBe(19.5)
    expect(ev.action_evs).toEqual([1.75, 0])
    expect(ev.action_ev_losses).toEqual([0, 1.75])
    expect(ev.frequencies).toEqual([p.weights.call, p.weights.fold])
  })

  it('weights class equities by blocker-correct compatible combinations', () => {
    const p = input()
    p.state.seats[p.state.toAct!].cards = [{ rank: 'A', suit: 'h' }, { rank: 'Q', suit: 'd' }]
    const control: MttRangeSets = { 10: [{ id: 'control', scenario: 'open', formats: ['mtt'], rangeTypes: ['gto'], stacks: [10], players: [8], hero: ['UTG'], range: { raise: 'AA, KK' } }] }
    const mock = structuredClone(table)
    const i = mock.data.classes.indexOf('aqo')
    mock.data.matrix[i][mock.data.classes.indexOf('aa')] = [0.1, 0, 0.9]
    mock.data.matrix[i][mock.data.classes.indexOf('kk')] = [0.9, 0, 0.1]
    const ev = terminalMttPreflopEv(p.state, setup, control, p, mock)!
    // Three AA combinations survive the ace blocker, all six KK combinations remain.
    expect(ev.equity).toBeCloseTo((3 * 0.1 + 6 * 0.9) / 9, 12)
  })

  it('never conditions on the actual opponent or folded hole cards', () => {
    const p = input()
    const before = terminalMttPreflopEv(p.state, setup, ranges, p, table)
    for (const seat of p.state.seats) if (seat.position !== p.state.hero) {
      seat.cards = [{ rank: '2', suit: 'c' }, { rank: '7', suit: 'd' }]
      seat.hand = '72o'
    }
    expect(terminalMttPreflopEv(p.state, setup, ranges, p, table)).toEqual(before)
  })

  it('refuses nonterminal, multiway, unknown-range and mismatched-action decisions', () => {
    const p = input()
    expect(terminalMttPreflopEv(p.state, setup, {}, p, table)).toBeNull()
    const multi = structuredClone(p)
    multi.state.seats.find((seat) => seat.folded)!.folded = false
    expect(terminalMttPreflopEv(multi.state, setup, ranges, multi, table)).toBeNull()
    const nonterminal = structuredClone(p)
    nonterminal.state.seats.find((seat) => seat.allIn)!.allIn = false
    expect(terminalMttPreflopEv(nonterminal.state, setup, ranges, nonterminal, table)).toBeNull()
    expect(terminalMttPreflopEv(p.state, setup, ranges, { weights: { raise: 0.1, call: 0.9, fold: 0 } }, table)).toBeNull()
  })
})
