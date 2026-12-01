import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import path from 'node:path'
import { terminalMttPreflopEv, type PreflopEquityTable } from '@/lib/mttPreflopEv'
import type { MttFullHandIndex, MttFullHandScript } from '@/lib/mttFullHands'
import type { MttRangeSets } from '@/lib/mttHandSim'
import type { Stack } from '@/lib/scenarios'

const root = process.cwd()
const table = JSON.parse(readFileSync(path.join(root, 'data/equity/georgelipoker-preflop-equity.json'), 'utf8')) as PreflopEquityTable
const index = JSON.parse(readFileSync(path.join(root, 'public/mtt-full-hands/index.json'), 'utf8')) as MttFullHandIndex
const ranges: MttRangeSets = {}
for (const stack of [5, 10, 20, 40, 100] as Stack[]) ranges[stack] = JSON.parse(readFileSync(path.join(root, `public/ranges/MTT_${stack}_GTO.json`), 'utf8'))
let total = 0
let covered = 0
for (const entry of index.hands) {
  const file = path.join(root, 'public/mtt-full-hands', entry.id + '.json')
  const original = readFileSync(file, 'utf8')
  const hand = JSON.parse(original) as MttFullHandScript
  for (const decision of hand.preflop.decisions) {
    total++
    const result = terminalMttPreflopEv(decision.state, { players: hand.players, rangeType: 'gto' }, ranges, decision, table)
    if (result) { decision.ev = result; covered++ } else { delete decision.ev }
  }
  const updated = JSON.stringify(hand)
  if (updated !== original) { writeFileSync(file + '.preflop-ev.tmp', updated); renameSync(file + '.preflop-ev.tmp', file) }
}
console.log(JSON.stringify({ preflopDecisions: total, terminalAllInCovered: covered, continuationSolverRequired: total - covered, source: table.credit, license: table.license }, null, 2))
