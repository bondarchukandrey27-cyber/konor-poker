import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { RangeEntry } from '@/data/types'
import type { Card } from '@/lib/cards'
import type { MttHandSetup, MttRangeSets } from '@/lib/mttHandSim'
import { buildMttSolverRequest } from '@/lib/mttPostflopRange'
import type { MttFullHandIndexEntry, MttFullHandScript } from '@/lib/mttFullHands'
import type { Stack } from '@/lib/scenarios'

const root = process.cwd()
const index = JSON.parse(readFileSync(path.join(root, 'public/mtt-full-hands/index.json'), 'utf8')) as { hands: MttFullHandIndexEntry[] }
const entry = index.hands.find((hand) => !hand.allInPreflop)!
const script = JSON.parse(readFileSync(path.join(root, 'public/mtt-full-hands', entry.id + '.json'), 'utf8')) as MttFullHandScript
const ranges: MttRangeSets = {}
for (const stack of [5, 10, 20, 40, 100] as Stack[]) {
  ranges[stack] = JSON.parse(readFileSync(path.join(root, 'public/ranges/MTT_' + stack + '_GTO.json'), 'utf8')) as RangeEntry[]
}
const setup: MttHandSetup = { players: script.players, rangeType: 'gto', stacks: Array.from({ length: script.players }, () => script.stack) }
const board = script.board.slice(0, 3).map((text) => ({ rank: text[0] as Card['rank'], suit: text[1] as Card['suit'] }))
const request = buildMttSolverRequest(script.preflop.completed, setup, ranges, board)
if (!request) throw new Error('Could not build request for ' + script.id)
const response = await fetch('http://127.0.0.1:8787/preflight', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ config_toml: request.config_toml }) })
const body = await response.json() as { estimated_peak_bytes?: number; solver_storage_bytes?: number; chance_map_bytes?: number; nodes?: { total: number }; boards?: number; error?: string }
if (!response.ok || body.estimated_peak_bytes === undefined || !body.nodes) throw new Error(body.error ?? 'Preflight failed')
console.log(JSON.stringify({ id: script.id, estimatedPeakMiB: Math.round(body.estimated_peak_bytes / 1048576), solverStorageMiB: Math.round((body.solver_storage_bytes ?? 0) / 1048576), chanceMapsMiB: Math.round((body.chance_map_bytes ?? 0) / 1048576), nodes: body.nodes.total, boards: body.boards }, null, 2))
