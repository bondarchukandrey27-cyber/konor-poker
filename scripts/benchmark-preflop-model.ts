import { readFileSync } from 'node:fs'
import { createOpponentPool } from '../src/lib/intelligentOpponents'
import { generateInteractiveMttHand, type MttRangeSets } from '../src/lib/mttHandSim'
import { preflopModelEv } from '../src/lib/preflopModelEv'

const ranges: MttRangeSets = { 20: JSON.parse(readFileSync('public/ranges/MTT_20_GTO.json', 'utf8')) }
const pool = createOpponentPool()
let seed = 33491
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const setup = { players: 6 as const, rangeType: 'gto' as const, seat: 'BB' as const, stacks: [20, 20, 20, 20, 20, 20], allowMultiway: true }
const results: Array<Record<string, number>> = []
const samples = Number(process.argv[2] ?? 256)
const target = Number(process.argv[3] ?? 10)
if (!Number.isInteger(target) || target < 1) throw new Error('Invalid benchmark size')
{
  const started = performance.now()
  let completed = 0
  let alternatives = 0
  for (let i = 0; i < target; i++) {
    const state = generateInteractiveMttHand(setup, ranges, random, 1000).hand
    const profiles = Object.fromEntries(state.seats.filter(seat => seat.position !== state.hero).map((seat, index) => [seat.position, pool[index % pool.length]]))
    const result = preflopModelEv(state, setup, ranges, profiles, samples, i + target * 17)
    if (!result.alternatives.length || result.alternatives.some(term => !Number.isFinite(term.evBb) || term.runouts !== samples)) throw new Error('Incomplete preflop Model EV result')
    alternatives += result.alternatives.length
    completed++
  }
  results.push({ target, completed, alternatives, samplesPerAlternative: samples, rollouts: samples * alternatives, elapsedMs: Number((performance.now() - started).toFixed(2)), avgMs: Number(((performance.now() - started) / completed).toFixed(4)) })
}
console.log(JSON.stringify({ results, opponents: pool.length, source: 'preflop-full-hand-model' }, null, 2))
