import { actPricedHand, dealPricedHand, type PricedHand } from './pricedHand'

let current: PricedHand | undefined
let revision = 0
self.onmessage = ({ data }) => {
  try {
    if (data.revision !== revision) return
    const next = data.players
      ? dealPricedHand(data.players)
      : actPricedHand(current!, data.index)
    const { hand, hero, terms, profiles } = next
    const { betting, terminal } = hand
    const count = terminal === 'showdown' ? 5 : { preflop: 0, flop: 3, turn: 4, river: 5 }[betting.street]
    const seats = betting.seats.map(s => ({ ...s, name: profiles[s.id]?.nickname ?? hero }))
    self.postMessage({ revision: revision + 1, seats, terms, hero, terminal, pot: betting.pot,
      board: hand.board.slice(0, count), cards: hand.holeCards[hero], payouts: hand.payouts?.payouts })
    current = next
    revision++
  } catch {
    self.postMessage({ error: true })
  }
}
