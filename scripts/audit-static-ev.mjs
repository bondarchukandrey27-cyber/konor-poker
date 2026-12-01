import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const base = 'public/solver/mtt20-btn-bb/'
const index = JSON.parse(readFileSync(base + 'index.json', 'utf8'))
const configHash = createHash('sha256').update(JSON.stringify(index.header.config)).digest('hex')
if (index.ev.configHash !== configHash || index.ev.shardNodeSpan !== 128) throw new Error('Config fingerprint mismatch')
let bucket = -1
let records = new Map()
let nodes = 0, actions = 0, unavailable = 0
const streets = {}
for (const filename of [...new Set(Object.values(index.lineIndex))].sort()) {
  for (const line of gunzipSync(readFileSync(base + filename)).toString().split('\n').filter(Boolean)) {
    const node = JSON.parse(line)
    const next = Math.floor(node.node / 128)
    if (next !== bucket) {
      bucket = next
      const file = 'ev-' + String(bucket).padStart(6, '0') + '.jsonl.gz'
      records = new Map(gunzipSync(readFileSync(base + file)).toString().split('\n').filter(Boolean).map((row) => { const value = JSON.parse(row); return [value.node, value] }))
    }
    const ev = records.get(node.node)
    const hash = createHash('sha256').update(JSON.stringify({ node: node.node, line: node.line, street: node.street, player: node.player, combos: node.combos, actions: node.actions, strategy: node.strategy })).digest('hex')
    if (!ev || ev.profile_hash !== hash || ev.config_hash !== configHash || ev.unit !== 'bb' || ev.scale !== 10000 || ev.line !== node.line || ev.action_evs_q.length !== node.strategy.length || ev.best_evs_q.length !== node.combos.length || ev.action_ev_losses_q.length !== node.strategy.length) throw new Error(`EV identity/shape mismatch: ${node.node}`)
    for (let slot = 0; slot < node.combos.length; slot++) {
      let best = -Infinity
      for (let action = 0; action < node.actions.length; action++) {
        const value = ev.action_evs_q[action * node.combos.length + slot]
        if (value === null) { unavailable++; continue }
        if (!Number.isInteger(value) || Math.abs(value) > 197501) throw new Error('Invalid chip EV')
        best = Math.max(best, value); actions++
      }
      if (best !== ev.best_evs_q[slot]) throw new Error(`Best EV mismatch ${node.node}`)
      for (let action = 0; action < node.actions.length; action++) {
        const i = action * node.combos.length + slot
        if (ev.action_ev_losses_q[i] !== best - ev.action_evs_q[i] || ev.action_ev_losses_q[i] < 0) throw new Error('EV loss mismatch')
      }
    }
    nodes++
    streets[node.street] = (streets[node.street] ?? 0) + 1
  }
}
if (nodes !== index.count || nodes !== index.ev.nodes || actions !== index.ev.coveredActionValues || unavailable !== index.ev.unavailableActionValues) throw new Error('Coverage manifest mismatch')
console.log(JSON.stringify({ nodes, streets, coveredActionValues: actions, unavailableActionValues: unavailable, exploitabilityPctOfPot: index.ev.exploitabilityPctOfPot, errors: 0 }, null, 2))
