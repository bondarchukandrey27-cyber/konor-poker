import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DECK } from './cards'
import { getMttSolverNode, getMttSolverNodeEvs, getMttSolverActionEvs, getMttSolverStrategy, solverComboIndex } from './solver'
import { loadSolverDecision, startSolverPlay } from './solverPlay'
import { evHistoryFields } from './strategyAssessment'
import { computeProfileStats } from './profileStats'
import { nextMttFullHandSolverStep, type MttFullHandScript } from './mttFullHands'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })
function diskFetch() {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    try { return new Response(readFileSync(path.join(process.cwd(), 'public', String(input).replace(/^\//, '')))) }
    catch { return new Response(null, { status: 404 }) }
  }) as typeof fetch
}
function firstHand(combos: number[]): [string, string] {
  for (let a = 0; a < DECK.length; a++) for (let b = a + 1; b < DECK.length; b++) {
    const x = DECK[a].rank + DECK[a].suit, y = DECK[b].rank + DECK[b].suit
    if (combos.includes(solverComboIndex(x, y))) return [x, y]
  }
  throw new Error('No live combo')
}

describe('EV dataset and playback integration', () => {
  it('loads the exact combo EV and strategy from the same static root and blocks stale profiles', async () => {
    diskFetch()
    const node = (await getMttSolverNode(''))!
    const hand = firstHand(node.combos)
    const evs = await getMttSolverActionEvs(node, hand)
    expect(evs).toHaveLength(node.actions.length)
    expect(evs!.every(Number.isFinite)).toBe(true)
    const strategy = (await getMttSolverStrategy('', hand))!
    expect(strategy.reduce((sum, s) => sum + s.probability, 0)).toBeCloseTo(1, 12)
    const decision = await loadSolverDecision(startSolverPlay(['Qs', 'Jh', '2h', '2c', '2d']), hand)
    expect(decision?.action_evs).toEqual(evs)
    const stale = { ...node, strategy: node.strategy.map((p, i) => i === 0 ? p + 1 : p) }
    expect(await getMttSolverNodeEvs(stale)).toBeNull()
    expect(await getMttSolverNodeEvs({ ...node, player: 1 - node.player })).toBeNull()
    const wrongNode = { ...node, node: -1 }
    expect(await getMttSolverActionEvs(wrongNode, hand)).toBeUndefined()
  }, 20000)

  it('ships all static nodes with a verified root baseline and coverage manifest', () => {
    const index = JSON.parse(readFileSync('public/solver/mtt20-btn-bb/index.json', 'utf8'))
    expect(index.count).toBe(82863)
    expect(index.ev.nodes).toBe(index.count)
    expect(index.ev.unavailableActionValues).toBe(0)
    expect(index.ev.coveredActionValues).toBe(107020114)
    expect(index.ev.exploitabilityPctOfPot).toBeLessThan(0.5)
    for (let p = 0; p < 2; p++) expect(index.ev.rootEvs[p]).toBeCloseTo(index.header.meta.root_evs.zero_sum[p], 5)
    // Verify action-major layout and fixed BB precision against the disk sidecar.
    const node = JSON.parse(gunzipSync(readFileSync('public/solver/mtt20-btn-bb/part-000.jsonl.gz')).toString().split('\n')[0])
    const ev = JSON.parse(gunzipSync(readFileSync('public/solver/mtt20-btn-bb/ev-000000.jsonl.gz')).toString().split('\n')[0])
    expect(ev.node).toBe(node.node)
    expect(ev.action_evs_q.length).toBe(node.combos.length * node.actions.length)
    expect(ev.best_evs_q.length).toBe(node.combos.length)
    for (let i = 0; i < ev.action_evs_q.length; i++) expect(ev.action_ev_losses_q[i]).toBe(ev.best_evs_q[i % node.combos.length] - ev.action_evs_q[i])
    expect(ev.unit).toBe('bb')
    expect(ev.scale).toBe(10000)
  })

  it('preserves a valid low-frequency mixed action as correct in history and profile', () => {
    const fields = evHistoryFields([2, 2], [0.99, 0.01], 1, 10, 'test-profile')
    expect(fields).toMatchObject({ best_ev_bb: 2, selected_ev_bb: 2, ev_loss_bb: 0 })
    const stats = computeProfileStats([{ is_correct: true, hero_position: 'BTN', actions: [{
      ...fields, position: 'BTN', selected: 'Call', street: 'turn', grade: 'correct',
      rating_version: 'action-ev-v1', strategy_frequency: 0.01,
    }] }])
    expect(stats.creatureCounts.barracuda).toBe(1)
    expect(stats.creatureCounts.octopus).toBe(0)
    expect(stats.ratingCounts.green).toBe(1)
    expect(evHistoryFields([2, 2], [0.99, 0.01], 1, 10, 'test-profile', false)).toEqual({})
  })

  it('retains EV provenance when playing saved Full Hands', () => {
    const index = JSON.parse(readFileSync('public/mtt-full-hands/index.json', 'utf8'))
    const hand = JSON.parse(readFileSync(`public/mtt-full-hands/${index.hands.find((h: { allInPreflop: boolean }) => !h.allInPreflop).id}.json`, 'utf8')) as MttFullHandScript
    const event = hand.postflop.events.find((e) => e.type === 'decision' && e.action_evs)
    if (event?.type !== 'decision') throw new Error('Expected covered hero event')
    const step = nextMttFullHandSolverStep(hand.postflop.events, 0, event.player)
    expect(step.step.decision?.action_evs).toEqual(event.action_evs)
    expect(step.step.decision?.solver_node_id).toBe(event.solver_node_id)
    expect(step.step.decision?.best_ev).toBe(event.best_ev)
  })
})
