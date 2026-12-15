import { readFileSync } from 'node:fs'

const limit = Number(process.argv[2] ?? 100)
if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be a positive integer')
const pack = JSON.parse(readFileSync('public/mtt-preflop-v1/index.json', 'utf8'))
const sample = pack.situations.slice(0, limit)
const counts = { exact: 0, model: 0, unavailable: 0 }
for (const item of sample) {
  const status = item.ev?.status === 'exact' ? 'exact' : item.ev?.status === 'model' ? 'model' : 'unavailable'
  counts[status] += 1
}
console.log(JSON.stringify({ requested: limit, returned: sample.length, counts, ids: sample.map((item) => item.id), policy: pack.evPolicy, note: 'No EV is generated here. Unpriced situations remain deferred until solver/model inputs are reviewed.' }, null, 2))
