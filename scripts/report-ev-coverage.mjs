import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const packPath = path.join(root, 'public', 'mtt-preflop-v1', 'index.json')
const terminalPath = path.join(root, 'public', 'terminal-bb-v2.json')
const fullHandEvPath = path.join(root, 'public', 'mtt-full-hands', 'preflop-ev-index.json')
const pack = JSON.parse(readFileSync(packPath, 'utf8'))
const terminal = JSON.parse(readFileSync(terminalPath, 'utf8'))
const fullHandEv = JSON.parse(readFileSync(fullHandEvPath, 'utf8'))
const situations = pack.situations ?? pack.hands ?? []
const byStatus = {}
for (const spot of situations) {
  const status = spot.ev?.status ?? 'unavailable'
  byStatus[status] = (byStatus[status] ?? 0) + 1
}
const exactTerminal = terminal.rows.filter((row) =>
  Number.isFinite(row.callEv) && Number.isFinite(row.foldEv) &&
  row.foldEv === 0 && Math.abs(row.finalPot - (row.pot + row.call - row.returned)) <= row.rounding + 1e-9,
).length
const report = {
  preflopPack: { total: situations.length, byStatus },
  verifiedTerminalCatalog: { total: terminal.rows.length, exactRows: exactTerminal },
  fullHandsTerminalSubset: {
    source: fullHandEv.source,
    policy: fullHandEv.policy,
    exactNodes: fullHandEv.nodes.length,
  },
  policy: {
    chartOnlyRowsAreNotUserDealable: true,
    terminalRowsHaveNumericCallFoldEv: true,
    continuationSolverRequiredForNonTerminalRows: true,
  },
}
console.log(JSON.stringify(report, null, 2))
if (exactTerminal !== terminal.rows.length) process.exitCode = 2
