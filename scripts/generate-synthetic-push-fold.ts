import { readFileSync } from 'node:fs'

type Equity = { data: { classes: string[]; matrix: number[][][] } }
type Row = { id: string; hero: string; position: string; effectiveStackBb: number; villainRange: string[]; actions: { action: 'fold' | 'call'; evBb: number }[]; source: string; assumptions: string[] }
const table = JSON.parse(readFileSync('data/equity/georgelipoker-preflop-equity.json', 'utf8')) as Equity
const positions = ['UTG', 'HJ', 'CO', 'BTN', 'SB']
const stacks = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50]
const villainRange = ['aa', 'kk', 'qq', 'aks', 'aqs']
const rows: Row[] = []
for (let index = 0; index < 100; index += 1) {
  const hero = table.data.classes[index % table.data.classes.length]
  const position = positions[Math.floor(index / stacks.length) % positions.length]
  const effectiveStackBb = stacks[index % stacks.length]
  const heroIndex = table.data.classes.indexOf(hero)
  const equity = villainRange.reduce((sum, villain) => sum + (table.data.matrix[heroIndex]?.[table.data.classes.indexOf(villain)]?.[0] ?? 0) + (table.data.matrix[heroIndex]?.[table.data.classes.indexOf(villain)]?.[1] ?? 0) / 2, 0) / villainRange.length
  if (!Number.isFinite(equity) || equity < 0 || equity > 1) throw new Error(`Invalid equity for ${hero}`)
  const potBeforeCall = 1.5
  const showdownPot = potBeforeCall + effectiveStackBb
  const callEv = equity * showdownPot - effectiveStackBb
  rows.push({ id: `synthetic-push-fold-${String(index + 1).padStart(3, '0')}`, hero, position, effectiveStackBb, villainRange, actions: [{ action: 'fold', evBb: 0 }, { action: 'call', evBb: callEv }], source: 'georgelipoker-equity-matrix-v1', assumptions: ['heads-up facing all-in', 'pot before decision = 1.5 bb', 'uniform weights across five documented villain classes', 'terminal incremental EV from decision point', 'not GTO; no ICM; no fold equity'] })
}
if (new Set(rows.map((row) => row.id)).size !== rows.length || rows.some((row) => row.actions.some((action) => !Number.isFinite(action.evBb)))) throw new Error('Synthetic batch invariant failed')
console.log(JSON.stringify({ count: rows.length, uniqueIds: new Set(rows.map((row) => row.id)).size, actionCoverage: rows.every((row) => row.actions.length === 2), source: rows[0].source, note: 'Synthetic push/fold Model EV calculated from the verified equity matrix; not solver/GTO.' }, null, 2))
