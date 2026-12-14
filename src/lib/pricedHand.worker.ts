import { actPricedHand, dealPricedHand, type PricedHand } from './pricedHand'
import { actSolverRiver, dealSolverRiver } from './solverRiver'

let current: PricedHand | ReturnType<typeof dealSolverRiver> | undefined
let revision = 0
self.onmessage = ({ data }) => {
  try {
    if (data.revision !== revision) return
    const next = data.river ? dealSolverRiver(Math.random,data.river) : data.players ? dealPricedHand(data.players)
      : current && 'profiles' in current ? actPricedHand(current, data.index)
      : actSolverRiver(current!, data.index)
    const { hand, hero, terms } = next
    const { betting, terminal } = hand
    const count = terminal === 'showdown' ? 5 : { preflop: 0, flop: 3, turn: 4, river: 5 }[betting.street]
    const seats = betting.seats.map(s => ({ ...s, name: 'profiles' in next ? next.profiles[s.id]?.nickname ?? hero : next.source }))
    self.postMessage({ revision: revision + 1, seats, terms, hero, terminal, pot: betting.pot,
      solver: 'source' in next ? next.source : null, ranges:'ranges' in next ? next.ranges : [],
      board: hand.board.slice(0, count), cards: hand.holeCards[hero], payouts: hand.payouts?.payouts })
    current = next
    revision++
  } catch {
    self.postMessage({ error: true })
  }
}
