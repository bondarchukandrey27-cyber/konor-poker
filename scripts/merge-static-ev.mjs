import { createReadStream, readFileSync, writeFileSync, renameSync, copyFileSync, existsSync, unlinkSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
const base = 'public/solver/mtt20-btn-bb/'
const original = readFileSync(base + 'index.json', 'utf8')
const index = JSON.parse(original)
const report = JSON.parse(readFileSync('work/static-solver-ev/evs.jsonl.report.json', 'utf8'))
if (report.nodes !== index.count || report.unit !== 'bb' || report.source !== 'quantized-export-profile') throw new Error('Invalid export report')
if (!existsSync('work/static-solver-ev/index.before-ev.json')) copyFileSync(base + 'index.json', 'work/static-solver-ev/index.before-ev.json')
const iterator = createInterface({ input: createReadStream('work/static-solver-ev/evs.jsonl'), crlfDelay: Infinity })[Symbol.asyncIterator]()
let nodes = 0
let covered = 0
let unavailable = 0
const configHash = createHash('sha256').update(JSON.stringify(index.header.config)).digest('hex')
let currentBucket = -1
let bucketRows = []
function flush() {
  if (currentBucket < 0) return
  const target = base + 'ev-' + String(currentBucket).padStart(6, '0') + '.jsonl.gz'
  writeFileSync(target + '.tmp', gzipSync(bucketRows.join('\n') + '\n'))
  renameSync(target + '.tmp', target)
  bucketRows = []
}
for (const filename of [...new Set(Object.values(index.lineIndex))].sort()) {
  for (const line of gunzipSync(readFileSync(base + filename)).toString().split('\n').filter(Boolean)) {
    const node = JSON.parse(line)
    const next = await iterator.next()
    if (next.done) throw new Error('Missing EV node')
    const values = JSON.parse(next.value)
    if (values.node !== node.node || values.action_evs_q.length !== node.strategy.length) throw new Error(`EV node order/shape mismatch: ${node.node}/${values.node}`)
    if (values.action_evs_q.some((x) => x !== null && (!Number.isInteger(x) || Math.abs(x) > 197501))) throw new Error('Invalid EV value or chip bound')
    for (const value of values.action_evs_q) value === null ? unavailable++ : covered++
    const profileHash = createHash('sha256').update(JSON.stringify({ node: node.node, line: node.line, street: node.street, player: node.player, combos: node.combos, actions: node.actions, strategy: node.strategy })).digest('hex')
    const best = node.combos.map((_, slot) => {
      const all = node.actions.map((_, action) => values.action_evs_q[action * node.combos.length + slot])
      return all.some((x) => x === null) ? null : Math.max(...all)
    })
    const losses = values.action_evs_q.map((value, slot) => value === null || best[slot % best.length] === null ? null : best[slot % best.length] - value)
    const bucket = Math.floor(node.node / 128)
    if (bucket < currentBucket) throw new Error('Unordered node IDs')
    if (bucket !== currentBucket) { flush(); currentBucket = bucket }
    bucketRows.push(JSON.stringify({ ...values, best_evs_q: best, action_ev_losses_q: losses,
      line: node.line, scale: report.scale, unit: report.unit, config_hash: configHash, profile_hash: profileHash }))
    nodes++
  }
}
flush()
if (!(await iterator.next()).done || nodes !== report.nodes || covered !== report.coveredActionValues || unavailable !== report.unavailableActionValues) throw new Error('EV coverage mismatch')
index.ev = { ...report, shardNodeSpan: 128, configHash, convention: 'net-chips-from-flop-root', precision_bb: 0.0001, generatedAt: new Date().toISOString() }
writeFileSync(base + 'index.json.tmp', JSON.stringify(index))
renameSync(base + 'index.json.tmp', base + 'index.json')
console.log(JSON.stringify({ nodes, coveredActionValues: covered, unavailableActionValues: unavailable, exploitabilityPctOfPot: report.exploitabilityPctOfPot }))

// Remove only the superseded sidecars created by this EV exporter. Original
// strategy shards are retained byte-for-byte.
for (const filename of [...new Set(Object.values(index.lineIndex))]) {
  const old = base + filename.replace('.jsonl.gz', '.ev.jsonl.gz')
  if (existsSync(old)) {
    const first = JSON.parse(gunzipSync(readFileSync(old)).toString().split('\n')[0])
    if (first.unit !== 'bb' || typeof first.profile_hash !== 'string') throw new Error('Unexpected legacy sidecar')
    unlinkSync(old)
  }
}
