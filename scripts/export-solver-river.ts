import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { importGTOpenNode } from '../src/lib/gtopenNode'
import { verifyRiver, type RiverRow } from '../src/lib/verifyRiver'

const source = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
const version = '3785ce5a18b1c297ad34aab61665f13f6755731b'
const { config, iterations, exploitPctPot } = source
assert.equal(config.tree.effective_stack, 1)
assert.equal(config.tree.starting_pot, 2)
assert.equal(config.tree.rake_pct, 0)
assert.equal(source.nodes.length, 4)
assert.ok(Number.isFinite(exploitPctPot) && exploitPctPot >= 0)
const board = source.nodes[0].board
const rows: RiverRow[][] = []
for (const [index, view] of source.nodes.entries()) {
  assert.deepEqual(view.board, board)
  assert.equal(view.player, [0,1,1,0][index])
  assert.equal(view.pot, index % 2 ? 3 : 2)
  const result = importGTOpenNode(view, config, version, iterations)
  rows.push(result.decisionNodes!.map(node => {
    const keys = index % 2 ? ['fold','call:1'] : ['check','bet:1']
    assert.deepEqual(Object.keys(node.actionEvs), keys)
    return { cards: node.nodeKey.slice(2), passive: node.actionFrequencies[keys[0]]!,
      a: node.actionEvs[keys[0]], b: node.actionEvs[keys[1]] }
  }))
}
const audit = verifyRiver(board, rows)
console.log(audit)
writeFileSync('src/lib/solverRiver.json', JSON.stringify({ version, iterations, exploitPctPot,
  board, ranges: [config.range_oop, config.range_ip], rows }, null, 2) + '\n')
