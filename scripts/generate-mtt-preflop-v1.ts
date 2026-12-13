import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { resolveActions } from '@/lib/range'
import { classifyPreflopErrors, preferredAction, type PreflopTrainingSituation } from '@/lib/preflopTraining'
import { preflopNodeKey } from '@/lib/preflopStrategy'
import type { RangeEntry } from '@/data/types'

const root = process.cwd()
const outDir = path.join(root, 'public', 'mtt-preflop-v1')
const output = path.join(outDir, 'index.json')
const checkpointFile = path.join(outDir, 'checkpoint.json')
const target = Number(process.argv.find((arg) => arg.startsWith('--count='))?.split('=')[1] ?? 5000)
const stacks = [5, 10, 20, 40, 100]
const profiles = ['TAG', 'LAG', 'Nit', 'Maniac', 'Calling Station']
const files = stacks.map((stack) => ({ stack, entries: JSON.parse(readFileSync(path.join(root, 'public', 'ranges', `MTT_${stack}_GTO.json`), 'utf8')) as RangeEntry[] }))
const situations: PreflopTrainingSituation[] = []
const seen = new Set<string>()
for (const { stack, entries } of files) for (const entry of entries) {
  const weights = resolveActions(entry.range)
  const candidates = [...weights.entries()].filter(([, value]) => value.raise > 0 && value.raise < 1 || value.call > 0 && value.call < 1)
  for (const [hand, actionWeights] of candidates) {
    for (const players of [6, 8, 9]) {
      const hero = entry.hero[0]
      const context = { format: 'mtt' as const, rangeType: 'gto' as const, stack, players: players as 6 | 8 | 9, hero, villain: entry.villain?.[0], actionHistory: [entry.scenario] }
      const nodeKey = preflopNodeKey(context)
      if (seen.has(`${entry.id}:${hand}:${players}`)) continue
      seen.add(`${entry.id}:${hand}:${players}`)
      situations.push({ id: `pf-${situations.length + 1}`, chartId: entry.id, nodeKey, hand, stack, players, hero, villain: entry.villain?.[0], scenario: entry.scenario, actionWeights, preferredAction: preferredAction(actionWeights), errorCategories: classifyPreflopErrors({ scenario: entry.scenario, hero, actionWeights }), ev: { status: 'unavailable' }, rangeModel: { type: 'gto', adaptationReady: true, opponentProfiles: profiles } })
      if (situations.length >= target) break
    }
    if (situations.length >= target) break
  }
  if (situations.length >= target) break
}
if (situations.length < target) throw new Error(`Only ${situations.length} unique boundary situations were available; refusing to duplicate hands.`)
mkdirSync(outDir, { recursive: true })
const payload = { version: 1, source: 'existing-mtt-charts', count: situations.length, evPolicy: 'exact-only-unless-explicit-model-inputs', situations }
writeFileSync(output, JSON.stringify(payload))
writeFileSync(checkpointFile, JSON.stringify({ version: 1, target, completed: situations.length, output }))
console.log(JSON.stringify({ output, completed: situations.length, chartRefs: new Set(situations.map((s) => s.chartId)).size, exactEv: 0, approximateEv: 0, unavailableEv: situations.length }, null, 2))
