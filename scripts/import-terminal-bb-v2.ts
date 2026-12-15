import { readFileSync } from 'node:fs'
import { MathResultArchive } from '../src/lib/mathEngineV1Archive'
import { validateTerminalBbV2Batch } from '../src/lib/terminalBbV2'
import { terminalRowsToMathResults } from '../src/lib/terminalMathAdapter'

const destination = process.argv[2]
const limitArg = process.argv.find(argument => argument.startsWith('--limit='))?.slice('--limit='.length)
const limit = limitArg === undefined ? Number.POSITIVE_INFINITY : Number(limitArg)
const completedAt = process.argv.find(argument => argument.startsWith('--completed-at='))?.slice('--completed-at='.length) ?? new Date().toISOString()
if (!destination || !Number.isInteger(limit) || limit < 1) throw Error('Usage: import-terminal-bb-v2 <destination> [--limit=N]')
if (!Number.isFinite(Date.parse(completedAt))) throw Error('completed-at must be an ISO timestamp')
const batch = validateTerminalBbV2Batch(JSON.parse(readFileSync('public/terminal-bb-v2.json', 'utf8')))
const results = terminalRowsToMathResults(batch.rows.slice(0, Math.min(limit, batch.rows.length)), completedAt)
const archive = new MathResultArchive(destination)
const imported = archive.saveBatch(results, { kind: 'exact', unit: 'bb', solver: { name: 'terminal-all-in-equity', version: 'georgelipoker-equity-matrix/1' }, model: 'terminal-equity-matrix' }, completedAt)
console.log(JSON.stringify({ sourceRows: batch.rows.length, imported: imported.manifest.results, actions: imported.manifest.actions, destination }, null, 2))
