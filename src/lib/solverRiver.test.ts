import { it, expect } from 'vitest'
import river from './solverRiver.json'
import rust from './rustRiver.json'
import { verifyRiver } from './verifyRiver'
import { importGTOpenNode } from './gtopenNode'
import { actSolverRiver, dealSolverRiver } from './solverRiver'

it.each(['Rust','GTOpen'] as const)('settles both seats, every river line and each response for %s', (source) => {
  const actions = new Set<string>()
  for (const seat of [0, .99]) for (const opponent of [0, .9999999999]) {
    for (const first of [0,1]) for (const second of [0,1]) {
      let game = dealSolverRiver(() => seat,source)
      expect(game.hand.board).toEqual(source === 'Rust' ? rust.board : river.board)
      for (const i of [first,second]) {
        if (game.hand.terminal) break
        const term = game.terms[i]
        actions.add(term.action.kind)
        expect(Number.isFinite(term.evBb)).toBe(true)
        game = actSolverRiver(game,i,()=>opponent)
      }
      expect(game.hand.terminal).toBeTruthy()
      expect(game.hand.betting.seats.reduce((s,p)=>s+p.stack,0)).toBe(4)
    }
  }
  expect(actions).toEqual(new Set(['fold','call','check','allin']))
})

it('matches all 244 solver values by explicit conditional payoff summation', () => {
  expect(verifyRiver(rust.board,rust.rows).actions).toBe(232)
  const report = verifyRiver(river.board, river.rows)
  expect(report.actions).toBe(244)
  expect(report.maxDeviation).toBeLessThan(2e-5)
  const wrong = structuredClone(river.rows)
  wrong[3][0].b += 1
  expect(() => verifyRiver(river.board, wrong)).toThrow('River mismatch')
})

it('requires complete finite action values and compatible hands', () => {
  const hand = { combo: 'AsAc', valid: 1, reach: 1, strategy: [.5,.5], evs: [0,3], ev: 1.5 }
  const solve = () => importGTOpenNode({ node_type: 'action', player: 0, board: river.board,
    pot: 3, put: [1,2], history: [], players: [{ hands: [hand] },{ hands: [] }],
    actions: [{ kind: 'fold', amount: 0 }, { kind: 'call', amount: 1 }] }, {}, 'fixture', 10)
  expect(solve().actions[1].ev).toBe(3)
  hand.combo = 'AsQs'
  expect(solve).toThrow()
  hand.combo = 'AsAc'
  hand.evs.pop()
  expect(solve).toThrow()
})
