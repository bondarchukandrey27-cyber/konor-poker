import { continuationAction, continuationEv } from './continuationEv'
import { inspectBettingGraph } from './bettingCoverage'
import { createOpponentPool, type OpponentProfile } from './intelligentOpponents'
import { multiwayLegalActions, playMultiwayPostflopAction, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import { createBettingState, validateBettingState } from './postflopBetting'

export type PricedHand = {
  hero: string
  hand: MultiwayPostflopHand
  profiles: Record<string, OpponentProfile>
  terms: ReturnType<typeof continuationEv>
}

function price(game: PricedHand, random: () => number, samples: number): PricedHand {
  let { hand } = game
  for (let n = 0; !hand.terminal && hand.nextPlayer !== game.hero; n++) {
    if (n >= 256) throw Error('Invalid betting path')
    hand = playMultiwayPostflopAction(hand, continuationAction(hand, game.profiles, random))
  }
  if (!validateBettingState(hand.betting).ok) throw Error('Invalid ledger')
  if (hand.terminal) {
    if (hand.betting.pot !== 0 || !hand.payouts) throw Error('Invalid settlement')
    return { ...game, hand, terms: [] }
  }
  const seed = Math.floor(random() * 4294967296)
  let terms = continuationEv(hand, game.profiles, samples, seed)
  // A long line can concentrate importance weights on very few holdings.
  // Keep the original draws as a prefix and count only the final pass.
  // Stop on weight quality, never on which action leads.
  if (samples === 512 && terms[0]?.calculation === 'monte-carlo' && terms[0].effectiveSamples < 100)
    terms = continuationEv(hand, game.profiles, 4096, seed)
  if (!terms.length || terms.length !== multiwayLegalActions(hand).length ||
      terms.some(t => ![t.evBb, t.gapBb, t.standardErrorBb, t.gapErrorBb].every(Number.isFinite))) {
    throw Error('Incomplete action pricing')
  }
  return { ...game, hand, terms }
}

const verified = new Set<string>()
const stackSets = {
  2: [[5,7],[10,8],[12,15],[18,16],[20,25],[25,10]],
  3: [[5,5,5],[6,5,7],[7,6,5],[5,8,6],[5,5,20],[12,5,5],[5,15,5]],
}

export function dealPricedHand(players: 2 | 3, random = Math.random, samples = 512): PricedHand {
  const ids = players === 2 ? ['SB','BB'] : ['SB','BB','BTN']
  const hero = players === 2 ? 'SB' : 'BTN'
  const pool = createOpponentPool()
  const profiles = Object.fromEntries(ids.filter(id => id !== hero).map(id =>
    [id, pool.splice(Math.floor(random() * pool.length), 1)[0]]))
  const deck = [...'23456789TJQKA'].flatMap(r => [...'cdhs'].map(s => r + s))
  const draw = () => deck.splice(Math.floor(random() * deck.length), 1)[0]
  const sets = stackSets[players]
  const stacks = sets[Math.floor(random() * sets.length)]
  const seats = ids.map((id, i) => {
    const committed = [.5, 1, 0][i]
    return { id, committed, streetCommitted: committed, stack: stacks[i] - committed }
  })
  const hand: MultiwayPostflopHand = {
    betting: createBettingState(seats), board: Array.from({length:5}, draw),
    holeCards: Object.fromEntries(ids.map(id => [id, [draw(), draw()]])),
    firstPostflopSeat: players === 2 ? 'BB' : 'SB', nextPlayer: hero, terminal: null,
  }
  {
    // Do not select cards based on the outcomes of trial showdowns. Graph
    // size depends only on the stacks. Keep the deal and retry smaller stacks.
    for (let attempt = 0; ; attempt++) {
      const key = JSON.stringify(hand.betting)
      if (verified.has(key)) break
      try {
        inspectBettingGraph(hand, 4500)
        verified.add(key)
        break
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'Graph exceeds budget' || attempt > 0) throw error
        hand.betting = createBettingState(seats.map(s => ({ ...s, stack: 5 - s.committed })))
      }
    }
  }
  return price({ hero, hand, profiles, terms: [] }, random, samples)
}

export function actPricedHand(game: PricedHand, index: number, random = Math.random, samples = 512): PricedHand {
  if (game.hand.nextPlayer !== game.hero || !game.terms[index]) throw Error('Invalid choice')
  const hand = playMultiwayPostflopAction(game.hand, game.terms[index].action)
  return price({ ...game, hand }, random, samples)
}
