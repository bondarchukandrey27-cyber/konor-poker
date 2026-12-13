import assert from 'node:assert/strict'
import { SolverHttpAdapter } from '../src/lib/mathEngineV1Adapter'
import { makeTreeKey } from '../src/lib/mathEngineV1'
import { verifyRiver, type RiverRow } from '../src/lib/verifyRiver'
import reference from '../src/lib/solverRiver.json'

const solver = new SolverHttpAdapter({ baseUrl: process.env.MATH_SOLVER_URL })
const config = `
board = "${reference.board.join(' ')}"
oop_range = "${reference.rows[0].map(h=>h.cards).join(',')}"
ip_range = "${reference.rows[2].map(h=>h.cards).join(',')}"
effective_stack = 1.0
starting_pot = 2.0
allin_threshold = 67.0
raise_cap = 0
max_iterations = 100
[sizings.oop.river.bet]
percents = [50.0]
[sizings.ip.river.bet]
percents = [50.0]
`
const split = (s: string) => [s.slice(0,2), s.slice(2)]
const rows: RiverRow[][] = []
for (const [node, group] of reference.rows.entries()) {
  const player = [0,1,1,0][node]
  const samples = group.map(({ cards }) => {
    const other = reference.rows[player ? 0 : 2].find(h => new Set([...split(h.cards),...split(cards)]).size === 4)!
    return {
      hero_player: player, seed: 1,
      oop_cards: split(player ? other.cards : cards), ip_cards: split(player ? cards : other.cards),
      line: [[0,0],[1,0],[0,0],[0,1,0]][node].map((selected,i) => ({ type:'decision', player:i%2, selected })),
    }
  })
  const hands = await solver.batchCanonicalMany({ config_toml: config, samples }, {
    treeKey: makeTreeKey({ config,node }), solverName: 'konor-mtt-solver-service',
    solverVersion: 'postflop-5fc7ee3', model: 'dcfr', kind: 'solver', unit: 'chips',
    zeroSumChipRoot: { startingPot:2, effectiveStack:1 }, player,
    simulations:null, errorBoundBb:null, assumptions:['HU river control'],
  }, { availableRamBytes:512*1024**2, reserveBytes:128*1024**2, estimatedPeakBytes:0 })
  assert.equal(hands.length,group.length)
  rows.push(hands.map((result,i) => {
    const d = result.decisionNodes!.at(-1)!
    const [passive,active] = Object.keys(d.actionEvs)
    assert.equal(Object.keys(d.actionEvs).length,2)
    assert.equal(passive,node%2 ? 'fold' : 'check')
    assert.ok(node%2 ? active === 'call' : ['bet:1','allin'].includes(active))
    assert.equal(split(d.nodeKey.split(':')[2]).sort().join(''),group[i].cards)
    return { cards:group[i].cards, passive:d.actionFrequencies[passive]!, a:d.actionEvs[passive], b:d.actionEvs[active] }
  }))
}
const audit = verifyRiver(reference.board, rows)
const root = (tree: RiverRow[][]) => {
  let total = 0, mass = 0
  for (const h of tree[0]) for (const ip of tree[2]) {
    if (new Set([...split(h.cards),...split(ip.cards)]).size !== 4) continue
    total += h.a*h.passive + h.b*(1-h.passive)
    mass++
  }
  return total/mass
}
console.log({ ...audit, rust:root(rows), gtopen:root(reference.rows) })
