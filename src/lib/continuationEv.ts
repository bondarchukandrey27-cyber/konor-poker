import { holdemStrength } from './holdemEvaluator'
import type { OpponentProfile } from './intelligentOpponents'
import { multiwayLegalActions, playMultiwayPostflopAction, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import { callAmount } from './postflopBetting'

type Profiles = Partial<Record<string, OpponentProfile>>
const deck = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank + s))
const visible = { preflop: 0, flop: 3, turn: 4, river: 5 }

// Educational continuation policy. PFR sets aggression, call propensity sets
// willingness to defend. Only current public cards and the actor's own cards enter.
export function continuationAction(hand: MultiwayPostflopHand, profiles: Profiles, random: () => number) {
  const actor = hand.nextPlayer!
  const legal = multiwayLegalActions(hand)
  const base = profiles[actor]?.base
  const cards = hand.holeCards[actor]
  const board = hand.board.slice(0, visible[hand.betting.street])
  const category = board.length ? holdemStrength(cards, board)![0] : cards[0][0] === cards[1][0] ? 1 : 0
  const price = callAmount(hand.betting, actor)
  const odds = price / Math.max(1, hand.betting.pot + price)
  const aggressive = legal.find(a => 'amountTo' in a)
  if (aggressive && random() < Math.min(.85, (base?.pfr ?? .18) + category * .09) * (1 - odds)) return aggressive
  const fold = legal.find(a => a.kind === 'fold')
  if (fold && random() < Math.max(0, odds + .25 - (base?.call ?? .2) - category * .13)) return fold
  return legal.find(a => a.kind === 'check' || a.kind === 'call')!
}

/** Incremental chip EV. Uniform unseen deals, importance weighted by a soft
 * high-card/pair/suited VPIP prior. No ICM or inference from folded cards.
 * The sampling error excludes policy bias. */
export function continuationEv(hand: MultiwayPostflopHand, profiles: Profiles, samples: number, seed: number,
  mode: 'auto' | 'sample' = 'auto') {
  const hero = hand.nextPlayer
  if (!hero || hand.terminal || !Number.isInteger(samples) || samples < 2) throw Error('Invalid rollout')
  const start = hand.betting.seats.find(s => s.id === hero)!.stack
  const board = hand.board.slice(0, visible[hand.betting.street])
  const known = [...board, ...hand.holeCards[hero]]
  const unseen = deck.filter(c => !known.includes(c))
  if (known.length !== visible[hand.betting.street] + 2 || unseen.length + known.length !== 52) throw Error('Invalid cards')
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const estimates = multiwayLegalActions(hand).map(action => ({ action, values: [] as number[] }))
  const opponents = hand.betting.seats.filter(s => !s.folded && s.id !== hero)
  const enumerate = mode === 'auto' && board.length === 5 && opponents.length === 1 &&
    estimates.length === 2 && estimates.some(e => e.action.kind === 'call') &&
    estimates.some(e => e.action.kind === 'fold')
  // A call closes this river. Enumerate each unordered pair exactly once.
  const pairs = enumerate ? unseen.flatMap((a, i) => unseen.slice(i + 1).map(b => [a, b])) : null
  if (pairs) samples = pairs.length
  const weights: number[] = []
  for (let sample = 0; sample < samples; sample++) {
    const pool = unseen.slice()
    const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0]
    const holeCards = { [hero]: hand.holeCards[hero] }
    let weight = 1
    for (const seat of hand.betting.seats) {
      if (seat.id === hero || seat.folded) continue
      const [a, b] = pairs ? pairs[sample] : [draw(), draw()]
      holeCards[seat.id] = [a, b]
      const profile = profiles[seat.id]
      if (profile) {
        const ranks = '23456789TJQKA'
        const strength = (ranks.indexOf(a[0]) + ranks.indexOf(b[0])) / 24 +
          Number(a[0] === b[0]) * .35 + Number(a[1] === b[1]) * .08
        weight *= 1 / (1 + Math.exp(6 * (.9 - profile.base.vpip - strength)))
      }
    }
    weights.push(weight)
    const deal = { ...hand, holeCards, board: board.concat(Array.from({ length: 5 - board.length }, draw)) }
    for (const estimate of estimates) {
      let current = playMultiwayPostflopAction(deal, estimate.action)
      for (let step = 0; !current.terminal; step++) {
        if (step >= 256) throw Error('Rollout exceeded betting bound')
        current = playMultiwayPostflopAction(current, continuationAction(current, profiles, random))
      }
      if (current.betting.pot !== 0 || !current.payouts) throw Error('Incomplete settlement')
      estimate.values.push(current.betting.seats.find(s => s.id === hero)!.stack - start)
    }
  }
  const sum = weights.reduce((a,b) => a + b, 0)
  const effectiveSamples = sum ** 2 / weights.reduce((a,b) => a + b*b, 0)
  const means = estimates.map(({ values }) =>
    values.reduce((acc,v,i) => acc + v * weights[i], 0) / sum)
  const best = means.indexOf(Math.max(...means))
  if (best < 0 || !means.every(Number.isFinite)) throw Error('Invalid decision estimates')
  function standardError(values: number[], mean: number) {
    if (pairs) return 0
    const variance = values.reduce((acc,v,i) => acc + ((v - mean) * weights[i]) ** 2, 0) / sum ** 2
    return Math.sqrt(variance * samples / (samples - 1))
  }
  return estimates.map(({ action, values }, index) => {
    const evBb = means[index]
    // All actions share the same hidden deal on each iteration. Use paired
    // differences to retain covariance when comparing the sample leader.
    const gapBb = means[best] - evBb
    const differences = values.map((v,i) => estimates[best].values[i] - v)
    const gapErrorBb = standardError(differences, gapBb)
    const uncertain = !pairs && (effectiveSamples < 100 || gapErrorBb === 0 || gapBb <= 3 * gapErrorBb)
    return { action, evBb, samples, effectiveSamples, method: 'model' as const,
      best, gapBb, gapErrorBb, uncertain: gapBb <= 1e-9 || uncertain,
      calculation: pairs ? 'exhaustive-river' as const : 'monte-carlo' as const,
      standardErrorBb: standardError(values, evBb) }
  })
}
