import { expect, it } from 'vitest'
import { actPricedHand, dealPricedHand } from './pricedHand'
import { multiwayLegalActions } from './multiwayPostflopFallback'

it('plays 1000 hands via the interactive table entry points', async () => {
  const full = process.env.SHARKY_FULL_PRICING === '1'
  const samples = full ? 512 : 2
  let seed = 312
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  let decisions = 0, alternatives = 0
  const opponents = new Set<string>()
  const streets = new Set<string>()
  const counters: Record<string,number> = {}
  const outcomes: Record<string,number> = {}
  let pairs = 0, lowMass = 0, retries = 0
  for (let i = 0; i < 1000; i++) {
    if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0))
    const players = i % 2 ? 3 : 2
    let game = dealPricedHand(players, random, samples)
    Object.values(game.profiles).forEach(p => opponents.add(p.id))
    const chips = game.hand.betting.seats.reduce((sum,s) => sum + s.stack + s.committed, 0)
    expect(new Set([...game.hand.board,...Object.values(game.hand.holeCards).flat()]).size).toBe(5 + players * 2)
    for (let turn = 0; !game.hand.terminal; turn++) {
      if (turn > 64) throw Error('Stalled decision')
      expect(game.hand.nextPlayer).toBe(game.hero)
      // A non-terminal state must never be treated as a skipped hand.  The
      // pricing layer must expose at least one legal alternative before the
      // caller can continue; terminal states are the only valid empty-term
      // result.
      expect(game.terms.length).toBeGreaterThan(0)
      expect(game.terms.map(t => t.action)).toEqual(multiwayLegalActions(game.hand))
      streets.add(game.hand.betting.street)
      const street = game.hand.betting.street
      counters[street] = (counters[street] ?? 0)+1
      if (game.terms[0].calculation !== 'monte-carlo') pairs++
      else if (game.terms[0].effectiveSamples < 100) lowMass++
      if (game.terms[0].samples === 4096) retries++
      for (const t of game.terms) {
        expect(['exact', 'solver', 'model']).toContain(t.method)
        expect(['exhaustive-multiway', 'exhaustive-flop', 'exhaustive-turn', 'exhaustive-river', 'monte-carlo']).toContain(t.calculation)
        expect(Number.isFinite(t.runouts) && t.runouts).toBeGreaterThan(0)
        expect(Number.isFinite(t.standardErrorBb) && t.standardErrorBb).toBeGreaterThanOrEqual(0)
        if (t.action.kind === 'fold') expect(t.evBb).toBe(0)
        expect(t.evBb).toBeLessThanOrEqual(chips+1e-7)
        expect(t.evBb).toBeGreaterThanOrEqual(-game.hand.betting.seats.find(s=>s.id===game.hero)!.stack-1e-7)
      }
      decisions++
      alternatives += game.terms.length
      const passive = game.terms.findIndex(t => ['check','call'].includes(t.action.kind))
      game = actPricedHand(game, random() < .45 ? passive : Math.floor(random() * game.terms.length), random, samples)
    }
    expect(game.hand.betting.seats.reduce((sum,s) => sum + s.stack, 0)).toBeCloseTo(chips, 7)
    expect(game.terms).toEqual([])
    outcomes[game.hand.terminal] = (outcomes[game.hand.terminal] ?? 0)+1
    if (full && i % 50 === 49) console.log({ hands: i + 1, decisions, alternatives })
  }
  expect(opponents.size).toBe(30)
  expect(streets.size).toBe(4)
  console.log({ decisions, alternatives, counters, outcomes, pairs, lowMass, retries })
}, process.env.SHARKY_FULL_PRICING === '1' ? 7200000 : 120000)
