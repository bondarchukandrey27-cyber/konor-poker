import { readFileSync } from 'node:fs'
import { writeFileSync } from 'node:fs'

type Equity = { data: { classes: string[]; matrix: number[][][] } }
type Row = { id: string; hero: string; position: string; effectiveStackBb: number; villainRange: string[]; actions: { action: 'fold' | 'call'; evBb: number }[]; source: string; assumptions: string[] }
const table = JSON.parse(readFileSync('data/equity/georgelipoker-preflop-equity.json', 'utf8')) as Equity
const requested = Number(process.argv.find((arg) => /^--count=/.test(arg))?.split('=')[1] ?? 100)
if (!Number.isInteger(requested) || requested < 1 || requested > 5000) throw new Error('--count must be between 1 and 5000')
const positions = ['UTG', 'HJ', 'CO', 'BTN', 'SB']
const stacks = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50]
const villainRanges = [['aa', 'kk', 'qq', 'aks', 'aqs'], ['aa', 'kk', 'aks', 'aqs', 'ajs'], ['kk', 'qq', 'jj', 'aks', 'kqs'], ['qq', 'jj', 'tt', 'aqs', 'kqs'], ['aa', 'aks', 'aqs', 'ajs', 'kqs'], ['jj', 'tt', '99', 'aks', 'kqs']]
const rows: Row[] = []
for (let index = 0; index < requested; index += 1) {
  const hero = table.data.classes[index % table.data.classes.length]
  const position = positions[Math.floor(index / stacks.length) % positions.length]
  const effectiveStackBb = stacks[index % stacks.length]
  const villainRange = villainRanges[Math.floor(index / (table.data.classes.length * positions.length)) % villainRanges.length]
  const heroIndex = table.data.classes.indexOf(hero)
  const equity = villainRange.reduce((sum, villain) => sum + (table.data.matrix[heroIndex]?.[table.data.classes.indexOf(villain)]?.[0] ?? 0) + (table.data.matrix[heroIndex]?.[table.data.classes.indexOf(villain)]?.[1] ?? 0) / 2, 0) / villainRange.length
  if (!Number.isFinite(equity) || equity < 0 || equity > 1) throw new Error(`Invalid equity for ${hero}`)
  const potBeforeCall = 1.5
  const showdownPot = potBeforeCall + effectiveStackBb
  const callEv = equity * showdownPot - effectiveStackBb
  rows.push({ id: `synthetic-push-fold-${String(index + 1).padStart(3, '0')}`, hero, position, effectiveStackBb, villainRange, actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: callEv }], source: 'georgelipoker-equity-matrix-v1', assumptions: ['heads-up facing all-in', 'pot before decision = 1.5 bb', 'uniform weights across five documented villain classes', 'terminal incremental EV from decision point', 'not GTO; no ICM; no fold equity'] })
}
if (new Set(rows.map((row) => row.id)).size !== rows.length || rows.some((row) => row.actions.some((action) => !Number.isFinite(action.evBb)))) throw new Error('Synthetic batch invariant failed')
const strategicKeys = new Set(rows.map((row) => `${row.hero}|${row.position}|${row.effectiveStackBb}|${row.villainRange.join(',')}`))
if (strategicKeys.size !== rows.length) throw new Error('Synthetic strategic duplicate detected')
if (process.argv.includes('--write')) writeFileSync(`public/synthetic-push-fold-v1-${rows.length}.json`, JSON.stringify({ schemaVersion: 'sharky-synthetic-push-fold-v1', kind: 'model', situations: rows }, null, 2) + '\n')
console.log(JSON.stringify({ count: rows.length, uniqueIds: new Set(rows.map((row) => row.id)).size, uniqueStrategicSpots: strategicKeys.size, actionCoverage: rows.every((row) => row.actions.length === 2), source: rows[0].source, written: process.argv.includes('--write'), note: 'Synthetic push/fold Model EV calculated from the verified equity matrix; not solver/GTO.' }, null, 2))
