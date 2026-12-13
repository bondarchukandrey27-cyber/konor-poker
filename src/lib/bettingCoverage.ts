import { multiwayLegalActions, playMultiwayPostflopAction, type MultiwayPostflopHand } from './multiwayPostflopFallback'
import { validateBettingState } from './postflopBetting'

/** Cards and policy weights do not affect the legal betting graph. Verify
 * structure only, with one representative runout for each settlement.
 * This does not cache EV, which also depends on the public action line. */
export function inspectBettingGraph(root: MultiwayPostflopHand, limit = 50000) {
  const depths = new Map<string, number>()
  const chips = root.betting.seats.reduce((s,p) => s+p.stack+p.committed, 0)
  let edges = 0, settlements = 0
  function visit(hand: MultiwayPostflopHand, depth: number): number {
    if (depth >= 256) throw Error('Betting loop')
    const b = hand.betting
    if (!validateBettingState(b).ok ||
        Math.abs(b.seats.reduce((s,p) => s+p.stack+p.committed, 0) - chips) > 1e-7)
      throw Error('Invalid betting ledger')
    if (hand.terminal) {
      if (!hand.payouts || b.pot !== 0 || hand.nextPlayer) throw Error('Invalid payout')
      settlements++
      return 0
    }
    const key = JSON.stringify([hand.nextPlayer,b])
    const cached = depths.get(key)
    if (cached !== undefined) return cached
    if (depths.size >= limit) throw Error('Graph exceeds budget')
    const actions = multiwayLegalActions(hand)
    if (!actions.length) throw Error('Dead end')
    edges += actions.length
    const remaining = 1 + Math.max(...actions.map(action =>
      visit(playMultiwayPostflopAction({ ...hand, publicLine: [] }, action), depth+1)))
    depths.set(key, remaining)
    return remaining
  }
  const depth = visit(root, 0)
  return { depth, nodes: depths.size, edges, settlements }
}
