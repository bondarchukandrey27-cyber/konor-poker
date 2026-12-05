import { readFileSync } from 'node:fs'

const pack = JSON.parse(readFileSync('public/mtt-preflop-v1/index.json', 'utf8'))
const situations = pack.situations ?? []
const ids = new Set(situations.map((item) => item.id))
const charts = new Set(situations.map((item) => item.chartId))
const scenarios = Object.fromEntries([...new Set(situations.map((item) => item.scenario))].sort().map((scenario) => [scenario, situations.filter((item) => item.scenario === scenario).length]))
const stacks = Object.fromEntries([...new Set(situations.map((item) => item.stack))].sort((a, b) => a - b).map((stack) => [stack, situations.filter((item) => item.stack === stack).length]))
const invalid = situations.filter((item) => !item.id || !item.chartId || !item.hand || !Number.isFinite(item.stack) || !item.rangeModel || !item.actionWeights)
if (situations.length !== 10000 || ids.size !== situations.length || invalid.length) throw new Error(`Preflop pack validation failed: count=${situations.length}, unique=${ids.size}, invalid=${invalid.length}`)
console.log(JSON.stringify({ count: situations.length, uniqueIds: ids.size, chartRefs: charts.size, scenarios, stacks, invalid: 0 }, null, 2))
