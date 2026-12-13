import { readFileSync } from 'node:fs'

const pack = JSON.parse(readFileSync('public/mtt-preflop-v1/index.json', 'utf8'))
const situations = pack.situations ?? []
const ids = new Set(situations.map((item) => item.id))
// IDs alone are not enough: a generated row must represent a distinct
// strategic spot (hand class, position, stack, table size, scenario, chart and
// action weights). This catches accidental duplication behind new IDs.
const strategicKeys = new Set(situations.map((item) => JSON.stringify({
  hand: item.hand,
  hero: item.hero,
  stack: item.stack,
  players: item.players,
  scenario: item.scenario,
  chartId: item.chartId,
  actionWeights: item.actionWeights,
})))
const charts = new Set(situations.map((item) => item.chartId))
const hands = new Set(situations.map((item) => item.hand))
const heroes = new Set(situations.map((item) => item.hero))
const playerCounts = new Set(situations.map((item) => item.players))
const scenarios = Object.fromEntries([...new Set(situations.map((item) => item.scenario))].sort().map((scenario) => [scenario, situations.filter((item) => item.scenario === scenario).length]))
const stacks = Object.fromEntries([...new Set(situations.map((item) => item.stack))].sort((a, b) => a - b).map((stack) => [stack, situations.filter((item) => item.stack === stack).length]))
const evStatus = Object.fromEntries([...new Set(situations.map((item) => item.ev?.status ?? 'missing'))].sort().map((status) => [status, situations.filter((item) => (item.ev?.status ?? 'missing') === status).length]))
const invalid = situations.filter((item) => !item.id || !item.chartId || !item.hand || !Number.isFinite(item.stack) || !item.rangeModel || !item.actionWeights)
if (situations.length !== 10000 || ids.size !== situations.length || strategicKeys.size !== situations.length || invalid.length || hands.size < 100 || heroes.size < 6 || playerCounts.size < 3) throw new Error(`Preflop pack validation failed: count=${situations.length}, unique=${ids.size}, strategic=${strategicKeys.size}, hands=${hands.size}, heroes=${heroes.size}, playerCounts=${playerCounts.size}, invalid=${invalid.length}`)
console.log(JSON.stringify({ count: situations.length, uniqueIds: ids.size, uniqueStrategicSpots: strategicKeys.size, uniqueHands: hands.size, heroes: heroes.size, playerCounts: [...playerCounts].sort((a, b) => a - b), chartRefs: charts.size, scenarios, stacks, evStatus, invalid: 0 }, null, 2))
