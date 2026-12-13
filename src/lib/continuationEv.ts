import { holdemStrength, determineShowdownWinner } from './holdemEvaluator'
import type { OpponentProfile } from './intelligentOpponents'
import { multiwayLegalActions, playMultiwayPostflopAction, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import { callAmount, legalPostflopActions, validateBettingState, type BettingState } from './postflopBetting'

type Profiles = Partial<Record<string, OpponentProfile>>
const deck = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(s => rank + s))
const visible = { preflop: 0, flop: 3, turn: 4, river: 5 }

// Educational continuation policy. PFR sets aggression, call propensity sets
// willingness to defend. Only current public cards and the actor's own cards enter.
function policy(state: BettingState, actor: string, cards: readonly string[], runout: readonly string[], profile?: OpponentProfile) {
  const legal = legalPostflopActions(state, actor)
  const base = profile?.base
  const board = runout.slice(0, visible[state.street])
  const category = board.length ? holdemStrength(cards, board)![0] : 0
  // Every seat is dealt uniformly. The profile affects which hands continue,
  // never the probability of receiving those cards in the first place.
  const [a, b] = cards
  const ranks = '23456789TJQKA'
  const strength = (ranks.indexOf(a[0]) + ranks.indexOf(b[0])) / 24 +
    Number(a[0] === b[0]) * .35 + Number(a[1] === b[1]) * .08
  const willingness = board.length ? 1 : 1 / (1 + Math.exp(6 * (.9 - (base?.vpip ?? .3) - strength)))
  const price = callAmount(state, actor)
  const odds = price / Math.max(1, state.pot + price)
  const sizes = legal.filter(a => 'amountTo' in a)
  const aggression = sizes.length ? Math.min(.85, (base?.pfr ?? .18) * willingness + category * .09) * (1 - odds) : 0
  const foldGivenPassive = Math.min(.99, Math.max(.01, odds + .25 - (base?.call ?? .2) - category * .13))
  const fold = price ? (1 - aggression) * (1 - willingness * (1 - foldGivenPassive)) : 0
  // A soft sizing prior allows bluffs and avoids excluding an observed shove.
  const sizeWeights = sizes.map((_, i) => Math.exp(i * (Math.min(category, 4) * .35 - 1)))
  const total = sizeWeights.reduce((a,b) => a+b, 0)
  return legal.map(action => ({
    action,
    probability: 'amountTo' in action ? aggression * sizeWeights[sizes.indexOf(action)] / total
      : action.kind === 'fold' ? fold : 1 - aggression - fold,
  }))
}

export function continuationAction(hand: MultiwayPostflopHand, profiles: Profiles, random: () => number) {
  const actor = hand.nextPlayer!
  const options = policy(hand.betting, actor, hand.holeCards[actor], hand.board, profiles[actor])
  let draw = random()
  for (const option of options) {
    draw -= option.probability
    if (draw < 0) return option.action
  }
  return options[options.length - 1].action
}

/** Incremental chip EV. Uniform unseen deals weighted by observed action
 * likelihoods, including folds. No ICM or access to actual folded cards.
 * The sampling error excludes policy bias. */
export function continuationEv(hand: MultiwayPostflopHand, profiles: Profiles, samples: number, seed: number,
  mode: 'auto' | 'sample' = 'auto') {
  const hero = hand.nextPlayer
  if (!hero || hand.terminal || !Number.isInteger(samples) || samples < 2) throw Error('Invalid rollout')
  if (!validateBettingState(hand.betting).ok) throw Error('Invalid chip ledger')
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
  const observedActors = new Set(hand.publicLine?.map(step => step.actor))
  const opponents = hand.betting.seats.filter(s => s.id !== hero && (!s.folded || observedActors.has(s.id)))
  const turnAllIn = board.length === 4 && hand.betting.seats.length === 2 && opponents[0]?.allIn
  const enumerate = mode === 'auto' && (board.length === 5 || turnAllIn) && opponents.length === 1 &&
    estimates.length === 2 && estimates.some(e => e.action.kind === 'call') &&
    estimates.some(e => e.action.kind === 'fold')
  // No future betting. Enumerate each unordered pair exactly once.
  const pairs = enumerate ? unseen.flatMap((a, i) => unseen.slice(i + 1).map(b => [a, b])) : null
  if (pairs) samples = pairs.length
  const weights: number[] = []
  for (let sample = 0; sample < samples; sample++) {
    const pool = unseen.slice()
    const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0]
    const holeCards = { [hero]: hand.holeCards[hero] }
    let weight = 1
    for (const seat of opponents) {
      const [a, b] = pairs ? pairs[sample] : [draw(), draw()]
      holeCards[seat.id] = [a, b]
      const profile = profiles[seat.id]
      for (const step of hand.publicLine ?? []) {
        if (step.actor !== seat.id) continue
        const observed = step.action
        const likelihood = policy(step.before, seat.id, [a,b], board, profile).find(({ action }) =>
          action.kind === observed.kind && (!('amountTo' in observed) ||
            ('amountTo' in action && Math.abs(action.amountTo - observed.amountTo) < 1e-8)))
        if (!likelihood) throw Error('Unmodelled action in public line')
        weight *= likelihood.probability
      }
    }
    weights.push(weight)
    if (pairs && turnAllIn) {
      const villain = opponents[0]
      const cost = callAmount(hand.betting,hero)
      const before = hand.betting.seats.find(s=>s.id === hero)!.committed
      const matched = 2 * Math.min(villain.committed, before + cost)
      let share = 0
      for (const river of unseen) {
        if (pairs[sample].includes(river)) continue
        const result = determineShowdownWinner(holeCards[hero],pairs[sample],[...board,river])
        if (!result) throw Error('Invalid turn runout')
        share += result === 'hero' ? 1 : result === 'split' ? .5 : 0
      }
      for (const e of estimates) e.values.push(e.action.kind === 'fold' ? 0 : matched * share / (unseen.length-2) - cost)
      continue
    }
    const deal: MultiwayPostflopHand = { ...hand, publicLine: [], holeCards, board: board.concat(Array.from({ length: 5 - board.length }, draw)) }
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
      runouts: pairs && turnAllIn ? samples * (unseen.length-2) : samples,
      calculation: pairs ? (turnAllIn ? 'exhaustive-turn' as const : 'exhaustive-river' as const) : 'monte-carlo' as const,
      standardErrorBb: standardError(values, evBb) }
  })
}
