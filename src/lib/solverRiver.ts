import data from './solverRiver.json'
import { multiwayLegalActions, playMultiwayPostflopAction, startMultiwayPostflop, type MultiwayPostflopHand } from './multiwayPostflopFallback'

const cards = (s: string) => [s.slice(0,2), s.slice(2)]
const pairs = data.rows[0].flatMap(oop => data.rows[2]
  .filter(ip => new Set([...cards(oop.cards), ...cards(ip.cards)]).size === 4)
  .map(ip => [oop.cards, ip.cards]))

function options(hand: MultiwayPostflopHand) {
  const node = (hand.nextPlayer === 'BB' ? [0,3] : [2,1])[hand.betting.pot - 2]
  const combo = hand.holeCards[hand.nextPlayer!].join('')
  const row = data.rows[node].find(r => r.cards === combo)
  const legal = multiwayLegalActions(hand)
  const expected = node % 2 ? 'fold,call' : 'check,allin'
  if (!row || legal.map(a => a.kind).join(',') !== expected ||
      !('amount' in legal[1]) || legal[1].amount !== 1) throw Error('Solver tree mismatch')
  return legal.map((action, i) => ({
    action, evBb: action.kind === 'fold' ? 0 : i ? row.b : row.a,
    frequency: i ? 1 - row.passive : row.passive,
    method: 'solver' as const,
  }))
}

function advance(hero: string, hand: MultiwayPostflopHand, random: () => number) {
  if (!hand.terminal && hand.nextPlayer !== hero) {
    const terms = options(hand)
    hand = playMultiwayPostflopAction(hand, terms[random() < terms[0].frequency ? 0 : 1].action)
  }
  if (hand.terminal ? hand.betting.pot !== 0 || !hand.payouts : hand.nextPlayer !== hero)
    throw Error('Unexpected river transition')
  return { hero, hand, terms: hand.terminal ? [] : options(hand) }
}

export function dealSolverRiver(random = Math.random) {
  // Sample pairs jointly, not one seat first: blockers alter the marginals.
  const [bb, sb] = pairs[Math.floor(random() * pairs.length)]
  const hand = startMultiwayPostflop({
    seats: ['BB','SB'].map(id => ({ id, stack: 1, streetCommitted: 0, committed: 1 })),
    board: data.board, street: 'river', firstPlayer: 'BB', holeCards: { BB: cards(bb), SB: cards(sb) },
  })
  return advance(random() < .5 ? 'BB' : 'SB', hand, random)
}

export function actSolverRiver(game: ReturnType<typeof dealSolverRiver>, index: number, random = Math.random) {
  return advance(game.hero, playMultiwayPostflopAction(game.hand, game.terms[index].action), random)
}
