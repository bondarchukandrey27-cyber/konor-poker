import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const folder = path.join(root, 'public/mtt-full-hands')
const index = JSON.parse(readFileSync(path.join(folder, 'index.json'), 'utf8'))
const order = ['SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO', 'BTN']
const streets = Object.fromEntries(['preflop', 'flop', 'turn', 'river'].map((street) => [street, { decisions: 0, covered: 0, actions: 0 }]))
const errors = []
const missing = []
let postflopHands = 0
let completePostflopHands = 0
let maxExploitability = 0
const fail = (id, message) => errors.push(`${id}: ${message}`)
function validate(id, evs, frequencies, best, losses) {
  if (!Array.isArray(evs) || !Array.isArray(frequencies) || evs.length !== frequencies.length || !evs.length || evs.some((ev) => !Number.isFinite(ev))) { fail(id, 'Invalid EV vector'); return }
  if (frequencies.some((p) => !Number.isFinite(p) || p < 0 || p > 1) || Math.abs(frequencies.reduce((a, b) => a + b, 0) - 1) > 0.001) fail(id, 'Invalid strategy frequencies')
  if (Math.abs(Math.max(...evs) - best) > 1e-7) fail(id, 'Best EV mismatch')
  if (!Array.isArray(losses) || losses.length !== evs.length || losses.some((loss, i) => !Number.isFinite(loss) || loss < 0 || Math.abs(loss - (best - evs[i])) > 1e-7)) fail(id, 'Invalid loss vector')
  if (evs.reduce((sum, ev, i) => sum + ev * frequencies[i], 0) > best + Math.abs(best) * 0.001 + 1e-6) fail(id, 'Strategy EV exceeds best action')
}
for (const item of index.hands) {
  const hand = JSON.parse(readFileSync(path.join(folder, item.id + '.json'), 'utf8'))
  for (const p of hand.preflop.decisions) {
    streets.preflop.decisions++
    if (!p.ev) continue
    const ev = p.ev
    validate(item.id, ev.action_evs, ev.frequencies, ev.best_ev, ev.action_ev_losses)
    if (ev.unit !== 'bb' || ev.source !== 'terminal-all-in-equity' || ev.includesICM !== false) fail(item.id, 'Invalid preflop provenance')
    if (Math.abs(ev.action_evs[0] - (ev.equity * ev.showdown_pot - ev.call_cost)) > 1e-7 || ev.action_evs[1] !== 0) fail(item.id, 'Terminal pot odds identity failed')
    const hero = p.state.seats[p.state.toAct]
    const active = p.state.seats.filter((s) => !s.folded && s.position !== p.state.hero)
    if (!hero || hero.position !== p.state.hero || active.length !== 1 || !active[0].allIn) fail(item.id, 'Preflop EV applied outside terminal scope')
    streets.preflop.covered++
    streets.preflop.actions += ev.action_evs.length
  }
  if (item.allInPreflop) continue
  postflopHands++
  const hero = order.indexOf(item.hero) < order.indexOf(item.villain) ? 0 : 1
  let complete = true
  for (const event of hand.postflop.events) {
    if (event.type !== 'decision' || event.player !== hero) continue
    if (!streets[event.street]) { fail(item.id, 'Unknown street'); continue }
    const street = streets[event.street]
    street.decisions++
    if (!event.action_evs) { complete = false; continue }
    validate(item.id, event.action_evs, event.frequencies, event.best_ev, event.action_ev_losses)
    if (event.action_evs.length !== event.actions.length || event.ev_unit !== 'bb') fail(item.id, 'Actions or units mismatch')
    const solver = hand.postflop.solver
    if (!solver || solver.payoff_unit !== 'chips' || !event.solver_node_id?.startsWith(solver.config_hash + ':') || solver.ev_convention !== 'net-chips-from-flop-root') fail(item.id, 'Missing exact solver provenance')
    if (!Number.isFinite(solver?.exploitability_pct_of_pot) || solver.exploitability_pct_of_pot < -0.001) fail(item.id, 'Invalid convergence measurement')
    maxExploitability = Math.max(maxExploitability, solver?.exploitability_pct_of_pot ?? 0)
    street.covered++
    street.actions += event.actions.length
  }
  if (complete) completePostflopHands++
  else missing.push(item.id)
}
const report = { generatedAt: new Date().toISOString(), indexedHands: index.hands.length, postflopHands, completePostflopHands, streets, maxExploitabilityPctOfPot: maxExploitability, missingPostflopHands: missing, errors }
console.log(JSON.stringify({ ...report, missingPostflopHands: missing.length }, null, 2))
if (process.argv.includes('--write')) writeFileSync(path.join(root, 'data/generated/mtt-full-hands-action-ev-20261129/coverage.json'), JSON.stringify(report, null, 2))
if (errors.length || (process.argv.includes('--require-complete') && completePostflopHands !== postflopHands)) process.exitCode = 1
