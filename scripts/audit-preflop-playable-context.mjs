import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const stacks = [5, 10, 20, 40, 100]
const positions = {
  6: ['LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  8: ['UTG', 'UTG1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  9: ['UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
}

/** Context audit only: passing does not establish replayability or numeric EV. */
export function auditPlayableContexts(situations, rangesByStack) {
  const chartMap = new Map()
  for (const stack of stacks) {
    for (const chart of rangesByStack[stack] ?? []) {
      const key = `${stack}:${chart.id}`
      if (chartMap.has(key)) throw new Error(`Duplicate chart reference: ${key}`)
      chartMap.set(key, chart)
    }
  }
  const eligibleIds = []
  const rejected = []
  const reasons = {}
  const ids = new Set()
  for (const spot of situations) {
    if (!spot.id || ids.has(spot.id)) throw new Error('Missing or duplicate situation ID')
    ids.add(spot.id)
    const chart = chartMap.get(`${spot.stack}:${spot.chartId}`)
    const allowed = positions[spot.players]
    const errors = []
    if (!allowed || !allowed.includes(spot.hero) ||
        (spot.villain && (!allowed.includes(spot.villain) || spot.hero === spot.villain))) {
      errors.push('invalid-table-position')
    }
    if (!chart) errors.push('missing-chart')
    else {
      if (chart.players && !chart.players.includes(spot.players)) errors.push('chart-table-mismatch')
      const needsVillain = spot.scenario !== 'open'
      if (!chart.formats?.includes('mtt') ||
          !chart.hero?.includes(spot.hero) ||
          chart.scenario !== spot.scenario ||
          (needsVillain && (!spot.villain || !chart.villain?.includes(spot.villain))) ||
          (!needsVillain && spot.villain) ||
          (chart.stacks && !chart.stacks.includes(spot.stack)) ||
          !chart.rangeTypes?.includes(spot.rangeModel?.type)) errors.push('chart-context-mismatch')
    }
    if (errors.length) {
      rejected.push({ id: spot.id, chartId: spot.chartId, players: spot.players, reasons: errors })
      for (const error of errors) reasons[error] = (reasons[error] ?? 0) + 1
    } else eligibleIds.push(spot.id)
  }
  return {
    total: situations.length,
    contextEligible: eligibleIds.length,
    contextRejected: rejected.length,
    reasons,
    eligibleIds,
    rejected,
    note: 'Read-only context audit. Eligible means chart/table/position match, not EV verified or deal proven.',
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = file => JSON.parse(readFileSync(file, 'utf8'))
  const pack = read('public/mtt-preflop-v1/index.json')
  const ranges = Object.fromEntries(stacks.map(stack => [stack, read(`public/ranges/MTT_${stack}_GTO.json`)]))
  const result = auditPlayableContexts(pack.situations, ranges)
  if (process.argv.includes('--details')) console.log(JSON.stringify(result, null, 2))
  else {
    const { eligibleIds, rejected, ...summary } = result
    console.log(JSON.stringify({ ...summary, examples: rejected.slice(0, 5) }, null, 2))
  }
}
