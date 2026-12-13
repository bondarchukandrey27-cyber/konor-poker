import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { importGTOpenNode } from '../src/lib/gtopenNode'

const source = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
assert.equal(source.nodes.length, 2)
assert.equal(source.config.range_oop, 'AA')
assert.equal(source.config.range_ip, 'KK')
assert.equal(source.config.tree.starting_pot, 2)
assert.equal(source.config.tree.rake_pct, 0)
const version = '3785ce5a18b1c297ad34aab61665f13f6755731b'
for (const [index, view] of source.nodes.entries()) {
  assert.equal(view.player, index)
  assert.deepEqual([...view.board].sort(), ['Qs','Jh','2h','3c','4d'].sort())
  const result = importGTOpenNode(view, source.config, version, source.iterations)
  const nodes = result.decisionNodes!
  assert.equal(nodes.length, 6)
  for (const {actionEvs: ev} of nodes) {
    if (index === 1) {
      assert.ok(Math.abs(ev.fold) < 1e-5 && Math.abs(ev['call:1'] + 1) < 1e-5)
    } else {
      assert.ok(ev.check >= 2-1e-5 && ev.check <= 3+1e-5)
      assert.ok(ev['bet:1'] >= 2-1e-5 && ev['bet:1'] <= 3+1e-5)
    }
  }
  console.log({ tree: result.treeKey, combos: nodes.length, example: nodes[0],
    iterations: source.iterations, exploitPctPot: source.exploitPctPot })
}
