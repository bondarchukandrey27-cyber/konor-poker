import { readFileSync, mkdirSync, openSync, writeSync, closeSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const base = 'public/solver/mtt20-btn-bb/'
const index = JSON.parse(readFileSync(base + 'index.json', 'utf8'))
mkdirSync('work/static-solver-ev', { recursive: true })
const fd = openSync('work/static-solver-ev/profile.jsonl', 'w')
let count = 0
try {
  for (const name of [...new Set(Object.values(index.lineIndex))].sort()) {
    const text = gunzipSync(readFileSync(base + name)).toString()
    writeSync(fd, text.endsWith('\n') ? text : text + '\n')
    count += text.split('\n').filter(Boolean).length
  }
} finally { closeSync(fd) }
if (count !== index.count) throw new Error('Strategy export count mismatch')
console.log(`Prepared ${count} original strategy nodes`)
