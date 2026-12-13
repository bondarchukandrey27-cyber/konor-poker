import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd(); const limit = Number(process.argv.find((arg) => /^--limit=/.test(arg))?.split('=')[1] ?? 100); if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be positive'); const folder = path.join(root, 'public/mtt-full-hands'); const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8')); const rows = []
for (const item of index.hands) {
  const hand = JSON.parse(readFileSync(path.join(folder, `${item.id}.json`), 'utf8'))
  for (let i = 0; i < (hand.preflop?.decisions ?? []).length; i += 1) {
    const decision = hand.preflop.decisions[i]; if (decision.ev?.source === 'terminal-all-in-equity') rows.push({ id: `${item.id}:preflop:${i}`, handId: item.id, street: 'preflop', actionCount: decision.ev.action_evs.length, source: decision.ev.source, unit: decision.ev.unit })
  }
  const heroIndex = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN'].indexOf(item.hero) < ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN'].indexOf(item.villain) ? 0 : 1
  for (let i = 0; i < (hand.postflop?.events ?? []).length; i += 1) { const event = hand.postflop.events[i]; if (event.type === 'decision' && event.player === heroIndex && Array.isArray(event.action_evs) && event.ev_unit === 'bb') rows.push({ id: `${item.id}:${event.street}:${i}`, handId: item.id, street: event.street, actionCount: event.action_evs.length, source: 'solver', unit: event.ev_unit, solverNodeId: event.solver_node_id }) }
}
const ordered = [...rows.filter((row) => row.street === 'preflop'), ...rows.filter((row) => row.street !== 'preflop')]
const catalog = { schemaVersion: 'sharky-verified-ev-catalog-v1', generatedAt: new Date().toISOString(), count: Math.min(limit, ordered.length), source: 'public/mtt-full-hands', note: 'Only archived decisions with validated EV provenance are included; chart-only situations are excluded.', situations: ordered.slice(0, limit) }
if (process.argv.includes('--write')) { mkdirSync(path.join(root, 'public'), { recursive: true }); writeFileSync(path.join(root, 'public/verified-ev-catalog-v1.json'), JSON.stringify(catalog, null, 2) + '\n') }
console.log(JSON.stringify({ count: catalog.count, preflop: catalog.situations.filter((row) => row.street === 'preflop').length, postflop: catalog.situations.filter((row) => row.street !== 'preflop').length, write: process.argv.includes('--write') }, null, 2))
