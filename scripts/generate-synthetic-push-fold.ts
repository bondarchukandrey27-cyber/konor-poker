import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { terminalBatch } from './terminalBatch'

const rows = terminalBatch()
if (!rows.length || rows.some(r => !Number.isFinite(r.callEv) || r.foldEv !== 0)) throw Error('Invalid terminal EV')
console.log({ total: rows.length, positive: rows.filter(r => r.callEv > 0).length,
  close: rows.filter(r => Math.abs(r.callEv) < 0.25).length, first: rows[0] })
const payload = JSON.stringify({ version: 2, rows })
console.log(createHash('sha256').update(payload).digest('hex'))
if (process.argv.includes('--write')) {
  writeFileSync('public/terminal-bb-v2.json', payload + '\n')
}
