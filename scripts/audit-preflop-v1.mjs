import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const index = JSON.parse(readFileSync(path.join(root, 'public/mtt-full-hands/index.json'), 'utf8'))
const files = readdirSync(path.join(root, 'public/mtt-full-hands')).filter((name) => name.endsWith('.json') && name !== 'index.json')
const handIds = new Set(index.hands.map((hand) => hand.id))
const report = { indexedHands: index.hands.length, jsonFiles: files.length, uniqueIds: handIds.size, preflopDecisions: 0, terminalEvDecisions: 0, missingEvDecisions: 0, duplicateFiles: files.length - handIds.size }
for (const entry of index.hands) {
  const filename = path.join(root, 'public/mtt-full-hands', `${entry.id}.json`)
  const hand = JSON.parse(readFileSync(filename, 'utf8'))
  for (const decision of hand.preflop?.decisions ?? []) {
    report.preflopDecisions++
    if (decision.ev?.source === 'terminal-all-in-equity') report.terminalEvDecisions++
    else report.missingEvDecisions++
  }
}
console.log(JSON.stringify({ ...report, exactTerminalCoverage: report.preflopDecisions ? report.terminalEvDecisions / report.preflopDecisions : 0, note: 'Missing EV is reported, never replaced with a fabricated value.' }, null, 2))
