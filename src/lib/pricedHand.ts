import { continuationAction, continuationEv } from './continuationEv'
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
  const terms = continuationEv(hand, game.profiles, samples, Math.floor(random() * 4294967296))
  if (!terms.length || terms.length !== multiwayLegalActions(hand).length ||
      terms.some(t => ![t.evBb, t.gapBb, t.standardErrorBb, t.gapErrorBb].every(Number.isFinite))) {
    throw Error('Incomplete action pricing')
  }
  return { ...game, hand, terms }
}

export function dealPricedHand(players: 2 | 3, random = Math.random, samples = 512): PricedHand {
  const ids = players === 2 ? ['SB','BB'] : ['SB','BB','BTN']
  const hero = players === 2 ? 'SB' : 'BTN'
  const pool = createOpponentPool()
  const profiles = Object.fromEntries(ids.filter(id => id !== hero).map(id =>
    [id, pool.splice(Math.floor(random() * pool.length), 1)[0]]))
  const deck = [...'23456789TJQKA'].flatMap(r => [...'cdhs'].map(s => r + s))
  const draw = () => deck.splice(Math.floor(random() * deck.length), 1)[0]
  const seats = ids.map((id, i) => {
    const committed = [.5, 1, 0][i]
    return { id, committed, streetCommitted: committed, stack: 5 + Math.floor(random() * 21) - committed }
  })
  const hand: MultiwayPostflopHand = {
    betting: createBettingState(seats), board: Array.from({length:5}, draw),
    holeCards: Object.fromEntries(ids.map(id => [id, [draw(), draw()]])),
    firstPostflopSeat: players === 2 ? 'BB' : 'SB', nextPlayer: hero, terminal: null,
  }
  return price({ hero, hand, profiles, terms: [] }, random, samples)
}

export function actPricedHand(game: PricedHand, index: number, random = Math.random, samples = 512): PricedHand {
  if (game.hand.nextPlayer !== game.hero || !game.terms[index]) throw Error('Invalid choice')
  const hand = playMultiwayPostflopAction(game.hand, game.terms[index].action)
  return price({ ...game, hand }, random, samples)
}
